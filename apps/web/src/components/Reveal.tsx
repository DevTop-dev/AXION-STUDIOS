'use client';
import { motion, useReducedMotion } from 'framer-motion';
/** A single entrance animation, used only for the hero. */
export default function Reveal({ children }: { children: React.ReactNode }) {
  const still = useReducedMotion();
  return <motion.div initial={still ? false : { opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 1.1, ease: [0.2, 0.7, 0.2, 1] }}>{children}</motion.div>;
}
