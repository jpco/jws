<; cat tmpl/header.html >

<title>jpco.io | Opaque resource handles for a shell</title>
<meta name=description content="Discussing a design for opaque resource handles for the extensible shell and how they may be used to improve file handling">

<; build-nav >

<main>
<h1>Opaque resource handles for a shell</h1>
<div class=time><time datetime=REPLACEME>REPLACEME</time></div>

<p>
Talking about future directions for <i>es</i>, a consistent problem has shown up in a few places by now.

<p>
input.html: The file descriptor for <code>$&amp;parse</code> should, ideally, be scoped <em>lexically</em> to <code>%interactive-loop</code> or <code>%batch-loop</code>, so it isn&rsquo;t accessible from user code.
But this creates an &ldquo;upward fd-arg&rdquo; problem: if you have a lexically-bound, invisible-to-users file descriptor, how do you actually represent that within a <code>%closure</code> string?
How would you represent that in a way that other processes can also open?
Depending on the file, you can&rsquo;t.
Pipes, for example, are specific to a particular process.

<p>
job-control.html: An ideal design for job control would use continuations.
But how would continuations be represented <em>at all</em>?
The answer is: they wouldn&rsquo;t, at least across processes.
There&rsquo;s just too much per-process state (open files, etc.) that, even if you had a way to serialize the in-memory continuation stack, you couldn&rsquo;t represent.

<p>
primitives.html: Lots of ideas for extensible primitives involve some kind of handles onto external state.
This is mentioned in the Inferno <i>sh</i> paper: Tk handles.
It&rsquo;s mentioned as a limitation of <i>sh</i> that there&rsquo;s no GC of Tk handles: windows must be explicitly closed.
Moreover, in-process Tk handles can&rsquo;t be transferred from one process to another at all.

<p>
All of these examples run directly against the current <i>es</i> requirement that all state should be externalizable as strings which can be losslessly read by another shell process.
If we want these objects in <i>es</i>, we should figure out how to deal with these kinds of <em>opaque</em> objects.


<h2>A design for opaque handles</h2>

<p>

</main>
