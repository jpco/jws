<; cat tmpl/header.html >

<title>jpco.io | Opaque resource handles for a shell</title>
<meta name=description content="Discussing a design for opaque resource handles for the extensible shell and how they may be used to improve file handling">

<; build-nav >

<main>
<h1>Opaque resource handles for a shell</h1>
<div class=time><time datetime=REPLACEME>REPLACEME</time></div>

<p>
When considering future directions for <i>es</i>, a consistent problem has shown up repeatedly.

<p>
In <a href=/es/input.html>an ideal future setup for shell input</a>, the file descriptor for <code>$&amp;parse</code> should, ideally, be scoped <em>lexically</em> to <code>%interactive-loop</code> or <code>%batch-loop</code>, so it isn&rsquo;t accessible from outside code.
But there isn&rsquo;t actually any way to do that: file descriptors are process-scoped and accessible to anyone who can guess a small number.
Supposing you could say something like <code>let (file = &lt;={%open $path})</code>, how would that be represented as a closure, if you couldn&rsquo;t use its file descriptor?
Some files could be represented as their path, but some files don&rsquo;t even have a path.

<p>
Similarly, an <a href=/es/job-control.html>ideal design for job control</a> would make use of first-class continuations.
But how would continuations be represented <em>at all</em>?
The answer is: they wouldn&rsquo;t, at least across processes.
There&rsquo;s just too much per-process state (open files awaiting close, child processes that need reaped) that, even if you had a way to serialize the in-memory continuation stack, you couldn&rsquo;t represent it; certainly not in a way that other processes could make use of.

<p>
Furthermore, lots of <a href=/es/primitives.html>ideas for extensible primitives</a> involve some kind of handles onto external state.
The <a href="https://inferno-os.org/inferno/papers/sh.pdf">Inferno <i>sh</i> paper</a> mentions the particular example of Tk handles.
It&rsquo;s mentioned as a limitation of <i>sh</i> that there&rsquo;s no automatic garbage collection for Tk handles: windows must be explicitly closed.
Moreover, in-process Tk handles can&rsquo;t be transferred from one process to another at all.

<p>
All of these examples&mdash;lexical file descriptors, continuations, and resource handles&mdash;run up against the current <i>es</i> design constraint that all state should be losslessly convertible to and from strings at will.
If we want these objects in <i>es</i>, then we need to figure out how to deal with objects that can&rsquo;t do this: <em>opaque</em> objects.


<h2>A brief design for opaque handles</h2>

<p>
The idea here is to create a single, common mechanism to support all of these related cases, using the syntax <code>%handle</code>.
A <code>%handle</code> is a direct analog to a <code>%closure</code>; where the latter is an element in a list representing a piece of code with a bound lexical context, the former is an element in a list representing a handle to some piece of other state&mdash;basically, a boxed pointer.

<p>
While a <code>%closure</code>&rsquo;s bindings and body both point to other garbage collected lists and code (necessitating the whole garbage-collection system that <i>es</i> has), a <code>%handle</code> generally only refers to a single, conceptually-atomic object (it&rsquo;s perfectly valid for GC to trace through a handle object, but largely the intent is for atomicity).
In memory, <code>%handle</code>s are reference-counted and automatically collected on the next GC pass when their reference count from GC memory hits zero.

<p>
Unlike a <code>%closure</code>, a <code>%handle</code> can&rsquo;t necessarily be freely created from its string representation.
What a bit of <code>%handle</code> syntax signifies, in fact, is a <em>dead handle</em>, and some kind of function call is required to recover a live handle from a dead one.
This leaves it up to user code whether and how a particular handle can be transfered between processes or saved for later.
This is based on the type of the handle, certainly, but can also be based on other factors, so that a handle can be treated appropriately depending on how it is being used.

<p>
Some examples:

<ul>
<li>
<p>
A <code>%handle(continuation)</code> simply has no mechanism for recovery, and probably contains no more information in its syntax than that simple word, or maybe a short ID to help users differentiate one continuation from another.

<li>
<p>
Something like <code>%handle(tk window <var>id</var>)</code> <em>may</em> have an implicit mechanism for recovery in whatever library of <code>$&amp;tk</code> primitives exists, but it would have to be designed to handle the fact that recovery can only work within the same process that produced the <code>%handle</code> string.

<li>
<p>
A file handle, represented with something like <code>%handle(fd <var>mode</var> <var>path</var>)</code>, could be reopened if the mode and path, as well as the calling context, were amenable to it.
One relatively straightforward example would be the history file used in the <code>%write-history</code> function: across <i>es</i> invocations, it would be totally reasonable for <code>%write-history</code> to reopen the history file upon its first call in a process.
On the other hand, pipes generally <em>can&rsquo;t</em> be reconstructed from some kind of input data; those would need a sort of degenerate <code>%handle(fd <var>fd</var>)</code> syntax that the handler primitives fail to reopen.

</ul>

<p>
Whether recovering a dead handle involves re-establishing access to the original in-memory resource (as in <code>%handle(tk ...)</code>) or creating a new, effectively equivalent handle (as in <code>%handle(fd a /path/to/history)</code>) is deliberately left up to the calling code.

<p>
There are three events that handles would need to handle implicitly via some kind of internal callback: externalization, finalization, and forking.
Externalization requires a handle to produce a list after its type in the syntax <code>%handle(<var>type</var> ...)</code>.
Sometimes this information can be precomputed or tracked separately by surrounding code, but it is expected that certain types of handles have externally-changeable state that would be hard, especially for a single-threaded runtime, to track separately.
The idea is that the information produced here would be sufficient for recovery, whatever that means for the particular handle type.

<p>
Finalization would also be necessary for many types of handles in order that they can be correctly kept in lexical bindings&mdash;an explicit goal for files, and an identified limitation in the Inferno <i>sh</i>&rsquo;s implementation of Tk handles.

<p>
Forking would be another, special case, especially because of how often a shell tends to fork.
Some handles (for instance, most file descriptors) are reasonable to carry over a fork, while some (like the PIDs of child processes) are nearly useless outside of their specific initial process.
Each handle type needs to define how it crosses a fork boundary, if it does at all.

<p>
It should be possible for all of these callbacks to be configurable by users, for handles that allow it: for example, the file handle used by <code>%parse</code> should be closed on fork, but by default file handles should be left open.
Because theey might be called during fork or a GC pass, these implicit callbacks are generally constrained in what they can do: no triggering further GCs, and no calling <i>es</i> code.

<p>
Handles would expose a separate hook for deterministic teardown, which <em>could</em> call <i>es</i> code.
These would be accessible from a single, shared <code>$&amp;close</code> primitive.
This generic primitive would be useful to have for simple, unified teardown logic.
The one other generic handle-related primitive I see being useful would be <code>$&amp;typeof</code>, to provide a straightforward call to branch other, per-handle-type code.
In general, any other behaviors probably depend too much on the semantics and constraints of the underlying resource, so they should have per-type primitives to manage them.

<p>
Can handles be called?
Seems sensical for something like a Tk widget.
Should this be via <code>%whatis</code>?


<h2>File handles</h2>

<p>
File handles would be sweet.
Lexical file descriptors!


<h2>Process handles</h2>

<p>
Process handles would be interesting.
<code>%handle(proc <var>pid</var>)</code>.
You could have persistent coprocesses with handles lexically bound to just a few functions, such that only those functions could manage it.
Your <code>$apids</code> becomes a normal list of process handles, and removing a process from that list would be basically equivalent to another shell&rsquo;s <code>disown</code>.
Of course, you&rsquo;d have to deal with the fact that commands like <code>kill $pid</code> need some kind of wrapper to be able to give them handles, and the fact that the encapsulation is leaky outside of the <i>es</i> process&rsquo;s own view.


<h2>More exotic handle flavors</h2>

<p>
Idk man, like, regexes?  Tk handles?


<h2>Implications and related work</h2>

<p>
<code>%whatis</code>, for callable handles

<p>
<code>%closure</code> cleanup

<p>
Free-variable analysis


</main>
