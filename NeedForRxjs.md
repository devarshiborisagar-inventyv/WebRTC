## Need of RXJS Specific for the Angular

```typescript
// WASM world (imperative — just fires a function)
this.client!.on_offer((fromId, data) => {
  // Can't use filter/switchMap/takeUntil here directly
  // So we push into Subject instead
  this.offer$.next({ fromId, data });  // ← push value IN
});

// RxJS world (reactive — operators now work)
this.offer$.pipe(
  filter(...),       // ← now these work
  switchMap(...),
  takeUntil(...)
).subscribe();
```

**Without Subject:**

typescript

```typescript
// Every operator you want means manually adding an if-statement
this.client!.on_offer((fromId, data) => {
  if (fromId === this._myId) return;        // manual filter
  this.handleIncomingOffer(data);           // no cancellation possible
  // if another offer arrives mid-way, both run — race condition
});
```

**With Subject:**

typescript

```typescript
this.offer$.pipe(
  filter(({ fromId }) => fromId !== this._myId),  // declarative
  switchMap(({ data }) => this.handleIncomingOffer(data)), // cancellable
  takeUntil(this.destroy$)                         // auto cleanup
).subscribe();
```

REGARDING RACE CONDITION in the manual setup


## 2. `destroy$` Subject — Single Teardown Switch

typescript

```typescript
private destroy$ = new Subject<void>();
```

This is a special-purpose Subject that acts as a **kill switch** for all subscriptions.

**How `takeUntil` works with it:**

typescript

```typescript
// takeUntil says: "keep this subscription alive UNTIL destroy$ emits"
fromEvent(this.pc, 'icecandidate').pipe(
  takeUntil(this.destroy$)   // watching and waiting
).subscribe();

// Later in disconnect():
this.destroy$.next();   // destroy$ emits → ALL takeUntil subscriptions die instantly
```

**Without destroy$ — the old painful way:**

typescript

```typescript
// You had to track every subscription manually
private sub1!: Subscription;
private sub2!: Subscription;
private sub3!: Subscription;

// Wire up
this.sub1 = this.offer$.subscribe(...);
this.sub2 = this.answer$.subscribe(...);
this.sub3 = this.iceCandidate$.subscribe(...);

// Cleanup — forget one and you have a memory leak
disconnect() {
  this.sub1.unsubscribe();
  this.sub2.unsubscribe();
  this.sub3.unsubscribe();  // ← what if you add sub4 and forget this?
}
```

**With destroy$:**

typescript

```typescript
disconnect() {
  this.destroy$.next();  // kills ALL subscriptions that have takeUntil(this.destroy$)
  // impossible to forget one
}
```

## 4. `filter` — Declarative Conditions

typescript

```typescript
this.offer$.pipe(
  filter(({ fromId }) => fromId !== this._myId),
  ...
)
```

**Before — imperative if inside callback:**

typescript

```typescript
if (fromId === this._myId) return;   // buried inside function body
this.handleIncomingOffer(data);
```

**After — filter in pipeline:**

typescript

```typescript
this.offer$.pipe(
  filter(({ fromId }) => fromId !== this._myId),  // reads like English
  switchMap(({ data }) => this.handleIncomingOffer(data))
)
```

The outcome is the same but the _intent_ is now visible at the pipeline level. Anyone reading the code sees "this stream only processes messages not from myself" without reading the function body.

## 5. `switchMap` vs `concatMap` — Controlling Async Overlap

This is the most important RxJS-specific change.

### switchMap (used for offer and answer)

**Rule: cancel the previous, start the new one**

typescript

````typescript
this.offer$.pipe(
  filter(({ fromId }) => fromId !== this._myId),
  switchMap(({ data }) => this.handleIncomingOffer(data))
)
```

**What it does internally:**
```
offer arrives #1 → handleIncomingOffer starts (async, doing setRemoteDescription...)
offer arrives #2 → handleIncomingOffer #1 is CANCELLED, #2 starts fresh
````

**Without switchMap — the race condition:**

typescript

```typescript
// Both run in parallel, second one may finish before first
// setRemoteDescription gets called twice, state is corrupted
this.handleIncomingOffer(data1);   // still running...
this.handleIncomingOffer(data2);   // also running... which wins?
```

**Why offer/answer use switchMap:** In WebRTC renegotiation, if a new offer arrives you want to drop the old one and handle only the latest. switchMap does exactly that.

## 5. `switchMap` vs `concatMap` — Controlling Async Overlap

This is the most important RxJS-specific change.

### switchMap (used for offer and answer)

**Rule: cancel the previous, start the new one**

typescript

````typescript
this.offer$.pipe(
  filter(({ fromId }) => fromId !== this._myId),
  switchMap(({ data }) => this.handleIncomingOffer(data))
)
```

**What it does internally:**
```
offer arrives #1 → handleIncomingOffer starts (async, doing setRemoteDescription...)
offer arrives #2 → handleIncomingOffer #1 is CANCELLED, #2 starts fresh
````

**Without switchMap — the race condition:**

typescript

```typescript
// Both run in parallel, second one may finish before first
// setRemoteDescription gets called twice, state is corrupted
this.handleIncomingOffer(data1);   // still running...
this.handleIncomingOffer(data2);   // also running... which wins?
```

**Why offer/answer use switchMap:** In WebRTC renegotiation, if a new offer arrives you want to drop the old one and handle only the latest. switchMap does exactly that.

### concatMap (should be used for ICE)

**Rule: queue them, run one at a time in order**

typescript

````typescript
this.iceCandidate$.pipe(
  filter(({ fromId }) => fromId !== this._myId),
  concatMap(({ data }) => this.handleIncomingIce(data))
  // Note: the code used switchMap here — concatMap is actually more correct
)
```

**What it does internally:**
```
ice #1 arrives → starts processing
ice #2 arrives → queued, waiting
ice #3 arrives → queued behind #2
ice #1 finishes → ice #2 starts
ice #2 finishes → ice #3 starts
```

**Why ICE needs concatMap not switchMap:**
ICE candidates must be added in order. If switchMap was used:
```
ice #1 arrives → addIceCandidate starts...
ice #2 arrives → ice #1 CANCELLED (bad! candidate never added)
````

You'd drop candidates mid-flight, causing connection failures.

## 6. `tap` — Side Effects Without Changing the Stream

typescript

```typescript
fromEvent<RTCPeerConnectionIceEvent>(this.pc, 'icecandidate').pipe(
  filter(e => !!e.candidate),
  tap(e => {
    console.log('[RTC] ICE candidate → sending');
    this.client!.send_ice_candidate(JSON.stringify(e.candidate));
  }),
  takeUntil(this.destroy$)
).subscribe();
```

`tap` lets you do something _with_ a value without transforming it. The event passes through unchanged.

**Think of it as:** a window into the stream for side effects — logging, sending, updating external state — while the stream itself continues unmodified.


## BehaviorSubject

It emits the current value to observer whenever they subscribes. 

```
`import { BehaviorSubject } from 'rxjs';`
`const subject = new BehaviorSubject(0); // 0 is the initial value`

`subject.subscribe({`
  `next: (v) => console.log(observerA: ${v}),`
`});`

`subject.next(1);`
`subject.next(2);`

`subject.subscribe({`
  `next: (v) => console.log(observerB: ${v}),`
`});`

`subject.next(3);`

`// Logs`
// observerA: 0`
// observerA: 1`
// observerA: 2`
// observerB: 2`
// observerA: 3`
// observerB: 3`
```

