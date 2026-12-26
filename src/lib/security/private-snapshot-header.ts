/** Authorization-sensitive snapshots must not be persisted in shared caches.
 * The actual HTTP response is still a protected-staging acceptance gate.
 */
export function applyPrivateSnapshotHeader(set:(name:'Cache-Control',value:string)=>void) {
  set('Cache-Control','private, no-store')
}
