'use client';
/* oxlint-disable next/no-html-link-for-pages -- Use browser document navigation: the hosted RSC transition is unreliable for these collection routes. */
import { forwardRef, type ComponentPropsWithoutRef } from 'react';
export const NativeLink = forwardRef<
  HTMLAnchorElement,
  ComponentPropsWithoutRef<'a'>
>(function NativeLink({ children, ...props }, ref) {
  return (
    <a {...props} ref={ref}>
      {children}
    </a>
  );
});
