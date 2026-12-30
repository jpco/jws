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
input.html: The file descriptor for <code>$&amp;parse</code> should, ideally, be scoped <em>lexically</em> to <code>%interactive-loop</code> or <code>%batch-loop</code>, so it isn&rsquo;t accessible from outside code.
But there isn&rsquo;t actually any way to do that: file descriptors are process-scoped and accessible to anyone who can guess a small number.
Supposing you could say something like <code>let (file = &lt;={%open $path})</code>, how would that be represented as a closure, if you couldn&rsquo;t use its file descriptor?
Some files could be represented as their path, but some files don&rsquo;t even have a path.

<p>
job-control.html: An ideal design for job control would make use of first-class continuations.
But how would continuations be represented <em>at all</em>?
The answer is: they wouldn&rsquo;t, at least across processes.
There&rsquo;s just too much per-process state (open files awaiting close, child processes that need reaped) that, even if you had a way to serialize the in-memory continuation stack, you couldn&rsquo;t represent it; certainly not in a way that other processes could make use of.

<p>
primitives.html: Lots of ideas for extensible primitives involve some kind of handles onto external state.
The Inferno <i>sh</i> paper mentions the particular example of Tk handles.
It&rsquo;s mentioned as a limitation of <i>sh</i> that there&rsquo;s no automatic garbage collection for Tk handles: windows must be explicitly closed.
Moreover, in-process Tk handles can&rsquo;t be transferred from one process to another at all.

<p>
All of these examples run up against the current <i>es</i> requirement that all state should be externalizable as strings which can be losslessly read by another shell process.
If we want these objects in <i>es</i>, we should figure out how to deal with these kinds of <em>opaque</em> objects.


<h2>A brief design for opaque handles</h2>

<p>
The idea here is to create a single, common mechanism for all of these related cases, with the syntax <code>%handle</code>
A <code>%handle</code> is a direct analog to a <code>%closure</code>; where the latter is an element in a list representing a piece of code, the former is an element in a list representing a handle to some piece of opaque state.

<p>
While a <code>%closure</code>&rsquo;s bindings and body can both point &ldquo;out&rdquo; to other state (necessitating the whole garbage-collection system that <i>es</i> has), a <code>%handle</code> should only refer to a single, conceptually-atomic object.
In memory, <code>%handle</code>s are reference-counted and automatically collected on the next GC pass when their reference count from GC memory hits zero.

<p>
Unlike a <code>%closure</code>, a <code>%handle</code> cannot be freely converted from its string representation.
What a bit of <code>%handle</code> syntax signifies, in fact, is a <em>dead handle</em>, and it requires some kind of call to a primitive to use the information carried by a dead handle to &ldquo;revive&rdquo;, or recover, it.
This allows different types of <code>%handle</code> to have different behaviors around transfers across processes; in fact, it allows the same kind of <code>%handle</code> to behave in different ways based on different contexts of use.

<p>
Some examples:

<ul>
<li>
<p>
A <code>%handle(continuation)</code> simply has no mechanism for recovery, and probably contains no more information in its syntax than that simple word, or maybe a short ID to help users differentiate one continuation from another.

<li>
<p>
Something like <code>%handle(tk window <var>id</var>)</code> may have an implicit mechanism for recovery in whatever library of <code>$&amp;tk</code> primitives exists, but it would have to be designed to handle the fact that recovery can only work within the same process that the <code>%handle()</code> string was produced.

<li>
<p>
A file handle, represented with something like <code>%handle(fd <var>mode</var> <var>path</var>)</code>, could be reopened if the mode and path, as well as the calling context, were amenable to it.
One relatively-straightforward example would be a history file descriptor used in the <code>%write-history</code> function: across <i>es</i> invocations, it would be totally reasonable for <code>%write-history</code> to reopen the history file upon its first call in a process.
On the other hand, pipes generally <em>can&rsquo;t</em> be reconstructed from some kind of input data; those would need a sort of degenerate <code>%handle(<var>fd</var>)</code> syntax that the handler primitives fail to reopen.

</ul>

<p>
Whether recovering a dead handle involves re-establishing access to the original backing resource (as in <code>%handle(tk ...)</code>) or creating a new, effectively equivalent backing resource (as in <code>%handle(fd a /path/to/history)</code>) is deliberately left up to the calling code.

<p>
Along with externalization, handles would need to handle both GC finalization and forking implicitly via a per-type internal hook.
These hooks can be configured in some way by users: for example, the file handle used by <code>%parse</code> should be closed on a fork (matching its current behavior), but many file handles shoudl be left open.
The exact on-fork and on-finalize behavior would have to depend on the handle, whether it&rsquo;s closing a file, freeing memory, or simply &ldquo;killing&rdquo; the handle without touching the backing resource, but neither can run arbitrary <i>es</i> code.

<p>
Handles would expose a separate hook for deterministic teardown (and teardown invoking <i>es</i> code).
Unlike the bulk of the behaviors discussed here, this would be a hook called by a single generic <code>$&amp;close</code> primitive, to try to keep resource cleanup code as simple as possible.
The one other generic handle-related primitive I see being useful would be <code>$&amp;type</code>, to provide a straightforward place to branch other, per-handle-type code.


</main>
