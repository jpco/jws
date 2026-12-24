<; cat tmpl/header.html >

<title>jpco.io | Effective es</title>
<meta name=description content="Recommendations for well-functioning, good-looking scripts written in the extensible shell.">

<; build-nav >

<main>
<h1>Effective <i>es</i></h1>
<div class=time><time datetime=TODO>TODO</time></div>

<p>
There aren&rsquo;t any style guides on the internet for the shell <i>es</i>, despite the fact that the shell works and looks better when certain choices are made than others.
This page intends to change that.
Some of these seem pretty universally agreed upon by people experienced with the shell; others are just my own personal opinion.

<p>
Please, just put your <code>{</code>s on the same line as your <code>if</code>s.

<p>
Use global variables if you know you need them; otherwise, use <code>let</code> and then, if that doesn&rsquo;t work how you want, switch to <code>local</code>.

<p>
There is no <code>let*</code> or <code>letrec</code> and there doesn&rsquo;t need to be, since you can just use assignment.

<p>
Prefer to produce data using return values and get data from functions with <code>&lt;={}</code>, rather than <code>`{}</code>; this preserves list structure and scope, and is forkless.

<p>
If you&rsquo;re concatenating a variable with something and you don&rsquo;t want the result to disappear, use <code>$^x^-blah</code>.

<p>
There are idiomatic ways to use <i>es</i> lists as key/value pairs and the like.

<p>
Note which functions and other callable things return data and which return success or failure.
It doesn&rsquo;t make sense to call <code>if {~~ ...}</code>; just use <code>if {~ ...}</code>.
You can do <code>if {~ &lt;={~~ ...} pattern}</code> if that&rsquo;s what you&rsquo;re going for.
Some things, like <code>access</code>, try to serve both of these functions.

<p>
A nice trick is to use literal <code>true</code> and <code>false</code> for boolean use-cases.
Then you can simply use <code>x = true; if $x {...}</code>, instead of the more verbose and less clear <code>if {result $x} {...}</code>.

<p>
Functions are going to be passed through the environment.
Be cool with that.
Lexical bindings don&rsquo;t go into the environment; use <code>noexport</code> for globals or dynamic bindings if you want that.
Do you want to use <code>-p</code>?

<p>
Always be prepared for exceptions to interrupt your business&mdash;use <code>unwind-protect</code>.
Re-throw exceptions you aren&rsquo;t specifically handling.
Use <code>$&amp;noreturn</code>.
Note how <code>error</code> is structured.
Don&rsquo;t use <code>-e</code> right now.

<p>
Use <code>let (orig = $fn-%whatever) fn %whatever {...}</code> to keep things composable.

<p>
Use <code>result</code> unless you need an early <code>return</code>.

<p>
Avoid <code>fork</code> and <code>eval</code>.
