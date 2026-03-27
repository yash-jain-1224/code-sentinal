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
      whileHover={{ scale: 1.1 }}
      whileTap={{ scale: 0.95 }}
      className="fixed bottom-6 right-6 z-30 group"
      title="Chat with Lisa — AI Assistant"
    >
      {/* Outer glow ring */}
      <motion.div
        className="absolute inset-0 rounded-full bg-gradient-to-r from-primary-500 to-purple-500 opacity-30 blur-lg"
        animate={{ scale: [1, 1.2, 1], opacity: [0.3, 0.15, 0.3] }}
        transition={{ duration: 3, repeat: Infinity }}
      />

      {/* Button */}
      <div className="relative w-14 h-14 rounded-full bg-gradient-to-br from-primary-600 to-purple-600 shadow-lg shadow-primary-500/40 flex items-center justify-center group-hover:shadow-xl group-hover:shadow-primary-500/50 transition-shadow">
        <SparklesIcon className="w-6 h-6 text-white" />

        {/* Update indicator */}
        {hasUpdates && (
          <motion.div
            className="absolute -top-0.5 -right-0.5 w-4 h-4 bg-emerald-400 rounded-full border-2 border-white"
            animate={{ scale: [1, 1.3, 1] }}
            transition={{ duration: 1, repeat: Infinity }}
          />
        )}
      </div>

      {/* Tooltip */}
      <div className="absolute bottom-full right-0 mb-2 px-3 py-1.5 bg-gray-900 text-white text-xs font-medium rounded-lg opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none">
        Chat with Lisa
        <div className="absolute top-full right-4 w-0 h-0 border-l-4 border-r-4 border-t-4 border-transparent border-t-gray-900" />
      </div>
    </motion.button>
  );
}
