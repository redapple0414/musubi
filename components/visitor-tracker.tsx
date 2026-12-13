'use client';
import { useEffect } from 'react';
import { visitSession } from '@/lib/visitor-session';
export default function VisitorTracker() {
  useEffect(() => {
    void visitSession().catch(() => {});
  }, []);
  return null;
}
