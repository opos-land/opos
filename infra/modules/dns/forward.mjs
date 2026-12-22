// The Email Worker that every address of the zone reaches through Email Routing's catch-all: it
// forwards each message to every destination in FORWARD_TO, since a rule of Email Routing forwards
// to one address alone
// (docs/adr/0198-route-every-address-of-opos-land-to-the-operators-through-an-email-worker.md).
// Cloudflare deploys it as one module with no imports, so it holds nothing else.

/** The addresses in `list`, split by commas or lines, trimmed, the blank and repeated dropped. */
export function destinations(list) {
  const addresses = (list ?? '').split(/[,\n]/).map((address) => address.trim())
  return [...new Set(addresses.filter((address) => address !== ''))]
}

export default {
  /**
   * Forwards the message to every destination and logs each it could not reach. Only when it
   * reaches none does it throw, so that Cloudflare answers the sender with a temporary error and
   * its server tries again: a retry after a partial failure would send the message again to the
   * destinations that have it, on every attempt while one destination cannot take it, such as one
   * its holder has not verified yet.
   */
  async email(message, env) {
    const to = destinations(env.FORWARD_TO)
    if (to.length === 0) throw new Error('FORWARD_TO names no destination')

    const results = await Promise.allSettled(to.map((address) => message.forward(address)))
    let failed = 0
    results.forEach((result, index) => {
      if (result.status === 'fulfilled') return
      failed += 1
      const reason = result.reason?.message ?? result.reason
      console.error(`Forwarding to ${to[index]} failed: ${reason}`)
    })
    if (failed === to.length) {
      throw new Error(`Forwarding reached none of ${to.length} destinations`)
    }
  },
}
