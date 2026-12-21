import {memo, type ReactNode} from 'react';

export interface FrozenProps {
  open: boolean;
  children: ReactNode;
}

/**
 * Stops updating its content once the dialog around it is closing. The parent usually clears the dialog's subject in
 * the same moment, and the text would vanish while the window is still fading out.
 */
const Frozen = memo(
  function Frozen({children}: FrozenProps) {
    return <>{children}</>;
  },
  (_previous, next) => !next.open
);

export default Frozen;
