// Flexbox split node container hosting two subtrees and a draggable divider.

import React, { useRef } from 'react';
import { useStudioLayoutContext } from './StudioLayoutContext';
import { findNodeById, getAllPanes } from './layoutTreeOps';
import { StudioSplitter } from './StudioSplitter';
import type { LayoutNode, SplitNode } from './layoutTypes';

export interface StudioSplitNodeProps {
  node: SplitNode;
  renderChild: (child: LayoutNode) => React.ReactNode;
}

export const StudioSplitNode: React.FC<StudioSplitNodeProps> = ({
  node,
  renderChild
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const { resizeSplit, layout } = useStudioLayoutContext();
  const visible = (child: LayoutNode) => getAllPanes(child).some(pane => findNodeById(layout, pane.id));
  const first = visible(node.first);
  const second = visible(node.second);
  const split = first && second;
  const isHorizontal = node.direction === 'horizontal';

  return (
    <div
      ref={containerRef}
      data-split-id={node.id} data-single={!split}
      className={`flex min-w-0 min-h-0 w-full h-full overflow-hidden ${
        isHorizontal ? 'flex-row' : 'flex-col'
      }`}
    >
      <div
        style={{
          display: first ? 'flex' : 'none',
          flex: split ? `${node.splitRatio} 1 0%` : 1,
          minWidth: 0,
          minHeight: 0,
          overflow: 'hidden'
        }}
        className="flex min-w-0 min-h-0"
      >
        {renderChild(node.first)}
      </div>

      {split && <StudioSplitter
        splitId={node.id}
        direction={node.direction}
        splitRatio={node.splitRatio}
        containerRef={containerRef}
        onResize={(ratio) => resizeSplit(node.id, ratio)}
      />}

      <div
        style={{
          display: second ? 'flex' : 'none',
          flex: split ? `${1 - node.splitRatio} 1 0%` : 1,
          minWidth: 0,
          minHeight: 0,
          overflow: 'hidden'
        }}
        className="flex min-w-0 min-h-0"
      >
        {renderChild(node.second)}
      </div>
    </div>
  );
};
