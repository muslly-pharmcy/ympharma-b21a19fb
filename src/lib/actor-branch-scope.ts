// A successful explicit empty array is organization-wide per membership semantics.
// Missing or malformed branch_scope must never be converted into unbounded access.
const identifier=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
export function resolveActorBranchScope(scope:unknown):string|null{
 if(!Array.isArray(scope)||scope.some(x=>typeof x!=='string'||!identifier.test(x)))throw new Error('Invalid organization branch scope')
 return scope.length?scope[0]:null
}
