#!/usr/local/bin/es -p

# This is a messy http server written in the extensible shell.
# Its main benefit is that, other than the "server loop" section, it requires
# no reloading at all to update content.  It also brings the benefits of shell
# scripting, where you can just run whatever commands you have.
#
# Requires ncat (from nmap) to run.  Other netcats should work too with tweaks.

#
# The server loop.  Tells ncat to run this script again when a request is
# received, but when that happens, $NCAT_LOCAL_PORT is set, so we know we
# don't need to run another server.
#

if {~ $IN_DOCKER true} {
	server-port = 8080
} {
	server-port = 8181
	IN_DOCKER = false
}

if {!~ $PORT ()} {
	server-port = $PORT
}

if {~ $child ()} {
	local (child = yup)
	forever {
		socat TCP-LISTEN:$server-port,reuseaddr,fork EXEC:$0,nofork || exit 3
	}
}


#
# Page-serving functions.
#

# Prints basic http response headers to stdout.
# Let's just support the codes we actually need.
let (
	code-200 = 'OK'
	code-301 = 'Moved Permanently'
	code-404 = 'Not Found'
	code-418 = 'I''m a teapot'
	code-500 = 'Internal Server Error'
)
fn respond code type flags {
	if {~ $#(code-$code) 0} {
		throw error respond un-handled HTTP status code $code
	}
	echo >[1=2] $method $reqpath '->' $version $code $(code-$code)
	echo $version $code $(code-$code)
	if {~ $code 3??} {
		echo Location: $destination
	}
	echo Content-Type: $type
	# Only cache resources in "prod" mode in a Docker container
	if {~ $flags cache && $IN_DOCKER} {
		echo Cache-Control: public, max-age=86400
	}
	echo
}

# Serve a static file, including printing the headers
fn serve file flags {
	let (mime-type = text/plain) {
		# Manually match the main file types, since file(1) doesn't
		# always get it right in the way we need.
		match $file (
		*.html	{mime-type = text/html}
		*.css	{mime-type = text/css}
		*.js	{mime-type = text/javascript}
		*	{mime-type = `` \n {file -b --mime-type $file}}
		)
		respond 200 $mime-type $flags
	}
	cat $file
}

# Build an html page.
# If there's anywhere in this script to focus on for performance, it's here.
# werc uses an awk script to translate from templated-html to rc?
fn build-page args {
	let (line = (); cmdbuf = ()) {
		while {!~ <={line = <=%read} ()} {
			if {~ $line '<;'*'>'} {
				cmdbuf = $cmdbuf <={~~ $line '<;'*'>'}
			} {
				if {!~ $#cmdbuf 0} {
					local (* = $args)
						eval <={%flatten \n $cmdbuf}
					cmdbuf = ()
				}
				echo $line
			}
		}
		if {!~ $#cmdbuf 0} {
			eval <={%flatten \n $cmdbuf}
		}
	}
}

# Serve a "built" html page.
fn serve-page file flags {
	respond 200 text/html $flags
	build-page < $file
}

# Print the top nav bar on a page based on headers and the request path.
fn build-nav {
	let (
		proto = <={
			if {!~ $#head-x-forwarded-proto 0} {
				result $head-x-forwarded-proto
			} {
				result http
			}
		}
		host = <={
			if {!~ $#head-host 0} {
				result $head-host
			} {
				result jpco.io
			}
		}
	)
	echo -n '<nav><pre><code>'^$proto^'://<a href=/>'^$^host^'</a>'

	let (accum = '')
	for (f = <={%split / $reqpath}) {
		accum = $accum^/^$^f
		echo -n '/<a href="'^$accum^'">'^$^f^'</a>'
	}
	echo '</code></pre></nav>'
}


#
# This is where the logic starts!
# Wrap it all in an exception handler that will yell in HTTP
#

let (opener = <=%read) {
	# Bail on the first signs of an attempted TLS connection.  We can't
	# handle it and if we don't stop now it'll just cause mayhem.
	if {~ $opener \x16\x03\x01*} {
		echo >[1=2] 'Bailing on attempted TLS connection...'
		exit
	}
	(method reqpath version) = <={%split ' ' <={~~ $opener *\r}}
}

catch @ exception {
	echo >[1=2] 'Exception while serving:' $exception
	respond 500 text/html
	build-page < page/500.html.es $exception
} {
	#
	# Parse the request.  Populate $method, $reqpath, $version, and variables
	# for any request headers.
	#

	let (q = <={~~ $reqpath *'?'*})
	if {!~ $q ()} {
		(reqpath query) = $q
		query = <={%split '&' $query}
	}

	# this whole bit is structured to try to minimize the number of fork/execs
	let (header-names = (); header-values = ()) {
		# read in headers
		let (h = ())
		while {!~ <={h = <=%read} \r} {
			let ((n v) = <={~~ $h *': '*\r})
			if {!~ $#n 0} {
				header-names = $header-names $^n
				header-values = $header-values $^v
			}
		}
		# convert to lowercase, if necessary
		if {~ $header-names *[A-Z]*} {
			local (lhns = $header-names) {
				eval `` '' {var lhns | awk '{print tolower($0)}'}
				header-names = $lhns
			}
		}
		# set the header variables
		for (n = $header-names; v = $header-values)
			head-$n = $v
	}

	#
	# Core routing/service logic.
	#

	if (
		# redirect www.jpco.io to jpco.io
		{~ $head-host www.jpco.io} {
			destination = https://jpco.io$reqpath
			respond 301 text/plain
			echo Redirecting to $destination ...
		}

		# draft built pages; only serve these locally
		# before "real" pages so we can draft changes too
		{!$IN_DOCKER && access -f draft/$reqpath^.es} {
			serve-page draft/$reqpath^.es
		}
		{!$IN_DOCKER && access -f draft/$reqpath/index.html.es} {
			serve-page draft/$reqpath/index.html.es
		}

		# built pages. don't cache these
		{access -f page/$reqpath^.es} {
			serve-page page/$reqpath^.es
		}
		{access -f page/$reqpath/index.html.es} {
			serve-page page/$reqpath/index.html.es
		}

		# static files
		{access -f static/$reqpath} {
			serve static/$reqpath cache
		}

		# 404
		{
			respond 404 text/html
			build-page < page/404.html.es
		}
	)
}
