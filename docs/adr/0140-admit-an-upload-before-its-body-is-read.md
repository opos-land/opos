# 0140. Admit an upload before its body is read

- Status: Accepted
- Date: 2026-12-04

## Context

A route that takes a file reads a JSON body of up to 21 MB, the file inside it as base64
([0041](0041-keep-uploaded-files-in-an-s3-bucket-behind-the-api.md)). Express parses a body
before routing, and the guards that judge the session and the rate limits run after it, so the
API read and parsed a body of that size for any request to such a route, signed in or not, and
for as many requests at once as were sent. A process of the API has a memory limit far below a
few dozen such bodies. A request body was also inflated when it came compressed, and the size
limit counted the inflated bytes.

## Decision

- Every route that takes a file asks a session, so its body is read only once its headers show
  one: the access cookie of the application its `Origin` names, verified as the guard verifies
  it, and an account that has uploads left this hour. An admitted upload spends one, whether or
  not its body ever comes or its route takes it. A request without them is answered from its
  headers alone, and its connection closes with the answer instead of reading the body first.
- An admitted upload holds one of a few slots of its process until its response ends: four at
  once, two of one account. An upload waits for a slot for ten seconds at most, then is answered
  `503` `request.busy`; one whose client leaves while it waits takes no slot.
- No request body is taken compressed, and no parser inflates one. A body a parser left unread is
  refused after the parsers, so nothing reads one past their limit.

## Alternatives

- **Uploads in parts, or straight to the bucket by an address the API signs.** The API would never
  hold a whole file; it is the larger change 0041 names, and a browser reaching the bucket goes
  against the storage's rule that only the API reads and writes it.
- **A limit at the ingress alone.** It counts requests per address, not what a body costs once
  read, and the API stays exposed wherever it runs behind another proxy, as on Dev.

## Consequences

- An upload without a session costs the API its headers and a token check, never its body.
- A process holds at most four bodies of an upload at once; more uploads sent together wait, and
  past ten seconds are refused as busy, which the applications already tell as a failure.
- The slots are counted in the memory of a process, as the rate limits are.
