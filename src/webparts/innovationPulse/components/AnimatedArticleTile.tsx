import * as React from 'react';
import { motion, useReducedMotion, HTMLMotionProps } from 'framer-motion';

interface IAnimatedArticleTileProps extends HTMLMotionProps<'button'> {
  index: number;
  columns: number;
}

export const AnimatedArticleTile: React.FC<IAnimatedArticleTileProps> = ({ index, columns, children, ...props }) => {
  const reduceMotion = useReducedMotion();
  const [visibleColumns, setVisibleColumns] = React.useState(columns);
  React.useEffect(() => {
    const narrow = window.matchMedia('(max-width: 640px)');
    const medium = window.matchMedia('(max-width: 900px)');
    const update = (): void => setVisibleColumns(narrow.matches ? 1 : medium.matches ? 2 : columns);
    update();
    narrow.addEventListener('change', update);
    medium.addEventListener('change', update);
    return () => { narrow.removeEventListener('change', update); medium.removeEventListener('change', update); };
  }, [columns]);
  return <motion.button {...props}
    initial={reduceMotion ? false : { opacity: 0, y: 12 }}
    whileInView={{ opacity: 1, y: 0 }}
    whileFocus={{ opacity: 1, y: 0 }}
    viewport={{ once: true, amount: 0.1 }}
    transition={{ duration: reduceMotion ? 0 : 0.4, delay: reduceMotion ? 0 : (index % visibleColumns) * 0.07, ease: 'easeOut' }}>
    {children}
  </motion.button>;
};
