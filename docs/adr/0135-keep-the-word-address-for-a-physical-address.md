# 0135. Keep the word address for a physical address

- Status: Accepted
- Date: 2026-12-03

## Context

The documents, the interface and its Polish catalog used "address" and "adres" for four things: a
venue's or a seller's physical address, a URL (a convention's or an edition's slug, a link in a
profile, the guardian consent form), an email address and, in the documents, a client's IP
address. The panel's form of an edition called its slug "Address" while the map of the same
edition called the venue's street "Address", under one message with one translation, and "Confirm
your address" or "write to this address" left the reader to guess which kind was meant.

## Decision

"Address" alone, and "adres" alone in Polish, names a physical address: a venue's or a seller's.
Every other kind is named by its kind, every time:

- a web address: "web address", "adres internetowy", in the interface; "URL" in the documents;
  `url` in code, and `slug` for the part of it that names a convention or an edition;
- an email address: "email address", "adres e-mail"; a sentence that already shows the address,
  such as "write to {contactEmail}", needs no word for it;
- an IP address: "IP address", "adres IP".

The terms are in the [glossary](../PRODUCT.md#3-glossary) and its catalog. A test of each catalog
refuses a message whose English or Polish text uses the bare word for anything but the physical
addresses it lists.

## Alternatives

- **Qualify every kind, the physical one too** ("postal address"). The venue's and the seller's
  forms are the only physical addresses, and their labels read naturally as they are.
- **Keep "address" for the web address and name the physical one otherwise** ("location"). The
  venue already has its own term, and a seller's registered address is an address in law.
- **"Adres strony" for the web address.** "Strona" is already the Polish word for a page, which
  made sentences such as "Pod tym adresem strony otwiera się strona konwentu".

## Consequences

- An interface message that names an address says which kind, and a new message with the bare word
  fails its catalog's test until it does or its physical address is listed there.
- Code comments, test names and identifiers outside the messages still use the bare word in
  places; they follow the rule as they are changed.
- The records accepted before this one keep their wording and file names.
