# AMCE10 website identity, 2026
 
Approved source: the supplied AMCE10 logo, shown with its original wordmark on the public navbar and footer. The separately rendered homepage artwork is decorative. It is not a product photograph and is never assigned to inventory. Both assets are locally served WebP. Invoice artwork and legacy assets are not replaced.

The existing Tailwind 4.2 design system and self-hosted IBM Plex Sans Arabic remain in use. Scoped CSS variables define light/dark colors for the site shell and homepage. Existing public routes, RTL, guest inquiry and prescription review remain available. The 3D backdrop's WebGL eligibility, motion settings, assistant widget, tools and policy logic are unchanged. The assistant affordance gains a visible label on wider screens.

Test: run the repository checks and the connection-repair Playwright suite in the mocked environment. Verify the live homepage separately after any publish. Rollback: revert the single identity PR and redeploy the resulting revision. No database changes are included.
