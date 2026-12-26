// The membership schema stores a NOT NULL uuid[]; only explicit [] grants
// organization-wide scope. Missing/malformed scope must never widen access.
const identifier = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

export function resolveActorBranchScope(scope: unknown): string | null {
  if (!Array.isArray(scope) || scope.some((value) => typeof value !== 'string' || !identifier.test(value))) {
    throw new Error('Invalid organization branch scope')
  }
  // Keep existing web behavior: the first authorized branch is the effective branch.
  return scope.length ? scope[0] : null
}
