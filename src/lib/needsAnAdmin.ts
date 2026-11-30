/** A community always has someone running it (the user, Nov 29): every
 *  write to its admin list refuses to leave it empty, and a community is
 *  never made without one, so a new submission always has someone to be
 *  emailed to and the console someone to sign in. */
export class NeedsAnAdminError extends Error {
  constructor() {
    super('A community needs at least one admin.')
    this.name = 'NeedsAnAdminError'
  }
}
