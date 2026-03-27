/**
 * AvatarFab — Floating Action Button to toggle the AI Avatar panel.
 * Shows a pulsing indicator and tooltip.
 */
import { motion } from 'framer-motion';
import { SparklesIcon } from '@heroicons/react/24/solid';

interface AvatarFabProps {
  onClick: () => void;
  hasUpdates?: boolean;
}

export default function AvatarFab({ onClick, hasUpdates }: AvatarFabProps) {
  return (
    <motion.button
      onClick={onClick}
      initial={{ scale: 0, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ type: 'spring', delay: 0.5 }}
      whileHover={{ scale: 1.08 }}
      whileTap={{ scale: 0.95 }}
      className="fixed bottom-5 right-5 z-30 group"
      title="Chat with Lisa — AI Assistant"
      aria-label="Open AI Assistant"
    >
      {/* Outer glow ring */}
      <motion.div
        className="absolute inset-0 rounded-full bg-neutral-900 dark:bg-white opacity-20 blur-lg"
        animate={{ scale: [1, 1.2, 1], opacity: [0.2, 0.1, 0.2] }}
        transition={{ duration: 3, repeat: Infinity }}
      />

      {/* Button */}
      <div className="relative w-12 h-12 rounded-full bg-neutral-900 dark:bg-white shadow-lg flex items-center justify-center group-hover:shadow-xl transition-shadow duration-150">
        <SparklesIcon className="w-5 h-5 text-white dark:text-neutral-900" />

        {/* Update indicator */}
        {hasUpdates && (
          <motion.div
            className="absolute -top-0.5 -right-0.5 w-3.5 h-3.5 bg-accent-success rounded-full border-2 border-white dark:border-dark"
            animate={{ scale: [1, 1.3, 1] }}
            transition={{ duration: 1, repeat: Infinity }}
          />
        )}
      </div>

      {/* Tooltip */}
      <div className="absolute bottom-full right-0 mb-2 px-2.5 py-1 bg-neutral-900 dark:bg-neutral-100 text-white dark:text-neutral-900 text-xs font-medium rounded-lg opacity-0 group-hover:opacity-100 transition-opacity duration-150 whitespace-nowrap pointer-events-none shadow-md">
        Chat with Lisa
        <div className="absolute top-full right-4 w-0 h-0 border-l-4 border-r-4 border-t-4 border-transparent border-t-neutral-900 dark:border-t-neutral-100" />
      </div>
    </motion.button>
  );
}
