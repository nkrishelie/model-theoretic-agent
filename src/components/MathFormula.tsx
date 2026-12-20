import React, { useMemo } from 'react';
import katex from 'katex';

interface MathFormulaProps {
  latex: string;
  displayMode?: boolean;
  className?: string;
}

export const MathFormula: React.FC<MathFormulaProps> = ({
  latex,
  displayMode = false,
  className = '',
}) => {
  const html = useMemo(
    () =>
      katex.renderToString(latex, {
        throwOnError: false,
        displayMode,
        strict: false,
      }),
    [latex, displayMode]
  );

  return (
    <span
      className={`inline-block max-w-full overflow-x-auto overflow-y-hidden py-0.5 align-middle ${className}`}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
};
