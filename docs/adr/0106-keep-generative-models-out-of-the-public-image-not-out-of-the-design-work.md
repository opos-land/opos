# 0106. Keep generative models out of the public image, not out of the design work

- Status: Accepted
- Date: 2026-11-26

## Context

OPOS's public image matters as much as its features, and the documents kept generative models away
from it with one broad rule: no AI-generated graphics, with images, logos and icons coming from a
designer or a licensed icon set ([PRODUCT.md 8](../PRODUCT.md#8-design-and-public-image)). Read as
written, the rule covered every picture a model could make.

The team now designs the interface itself
([0105](0105-build-the-frontends-from-shadcn-ui-with-a-look-the-team-designs-itself.md)), and that
reading reached into the design work: a mock-up a model makes to compare two directions was barred
like a logo, though it shows the public nothing and is never shipped. The team meant the rule for
what presents OPOS to the public, and for nothing else.

## Decision

- What presents OPOS to the public never comes from a generative model: a logo, a promotional
  graphic, an illustration or other brand imagery, in the product or about it. It comes from the
  designer or from a licensed source.
- The design work is free of the rule. A mock-up or a reference a generative model made to explore
  or compare a look is working material.
- Working material is never shipped: an image a generative model made enters neither the product
  nor the repository.
- The interface's icons come from a licensed icon set. A shape the interface draws in its own
  code, such as the mark of a scale, is part of the design and no graphic.

The rule is in [PRODUCT.md 8](../PRODUCT.md#8-design-and-public-image).

## Alternatives

- **The rule as it was written.** It kept the design work from comparing directions in pictures
  before building one, and protected nothing: no mock-up reaches the public.
- **No rule.** The public image is the one place the team wants no picture a model made, and that
  has not changed.
- **Generated images in the repository as placeholders, until the designer's arrive.** A
  placeholder in the repository is one release away from the public.

## Consequences

- An agent asked for a logo, a promotional graphic or an illustration for the product still
  refuses and leaves the place empty.
- A tool that keeps its mock-ups inside the checkout keeps them out of git.
- A test fixture a tool draws from code stays allowed: it is no graphic.
