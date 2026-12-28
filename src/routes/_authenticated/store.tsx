import { createFileRoute, Outlet, redirect } from '@tanstack/react-router'

// Only the legacy list index redirects. Nested product-code links still
// resolve through the identity-only child and its canonical inquiry link.
export const Route=createFileRoute('/_authenticated/store')({
  beforeLoad:({location})=>{
    if(location.pathname.replace(/\/+$/, '')==='/store')throw redirect({to:'/shop'})
  },
  component:Outlet,
})
