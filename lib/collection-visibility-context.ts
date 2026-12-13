'use client';
import { createContext } from 'react';
/** Portaled dialogs must disappear with their identity while an account is checked. */
export const CollectionVisibilityContext = createContext(false);
