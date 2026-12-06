# 0150. Serve the picture of a shared link as JPEG

- Status: Accepted
- Date: 2026-12-05

## Context

Every variant of an image is WebP ([image variants](../specs/0013-image-variants.md), V2;
[0042](0042-keep-a-cleaned-master-of-an-image-and-make-its-variants-in-imgproxy.md)): it is the
smallest for a page, and every browser the portal supports reads it. The picture of a shared link
is read by no browser but by the messaging app or the social network the link is pasted in, and some of them
read no WebP and show no picture
([0091](0091-fill-the-head-of-the-portals-pages-on-a-server-beside-it.md)). The pictures the orgs
choose for their links ([0149](0149-let-the-orgs-choose-the-picture-and-the-description-of-a-shared-link.md))
and the logo shown in their place are made for those readers alone.

## Decision

- A variant declares its format, WebP unless it says JPEG. The image server makes it in that
  format, and it is kept and served with that type.
- The picture of a shared link is a JPEG variant, and the convention's logo gains one, `preview`,
  for a link with no picture of its own. What is transparent in the picture is made white.
- Every other variant stays WebP, and the master keeps the format it came in.

The rule is in [ARCHITECTURE.md, Applications and packages](../ARCHITECTURE.md#applications-and-packages).

## Alternatives

- **WebP, as every variant.** One format, but the pictures are made for the places that read none.
- **PNG.** Read everywhere and keeping transparency, but a photograph of 1200 × 630 weighs several
  times its JPEG, and some places refuse a picture over their limit.
- **The master served as it is.** No variant to make, but the master is up to 4096 pixels a side,
  in any of three formats, WebP among them, and uncropped.

## Consequences

- A kind's variants are no longer all WebP: what makes, keeps and serves a variant reads its
  format from the kind.
- A JPEG weighs more than a WebP of the same picture; the pictures of shared links are few and read
  by the places they are shared in, not by every visitor.
- A logo with a transparent background shows on white in a preview, also where the preview is
  dark.
