import { useState, useLayoutEffect } from 'react';
import { useReactFlow, type Position } from '@xyflow/react';
import type { ControlPointMove, Point, EdgeData } from '../types';
import {
  isHorizontalPosition,
  calculateNewControlPoints,
  calculateEdgeGeometry,
} from '../utils/edgePath';
import { useLatest } from './useLatest';

interface UseControlPointDragParams {
  sourceId: string;
  targetId: string;
  id: string;
  sourceX: number;
  sourceY: number;
  targetX: number;
  targetY: number;
  sourcePosition: Position;
  targetPosition: Position;
  data: EdgeData | undefined;
}

export const useControlPointDrag = ({
  id,
  sourceId,
  targetId,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  data,
}: UseControlPointDragParams) => {
  const { screenToFlowPosition } = useReactFlow();
  const [draggingHandle, setDraggingHandle] = useState<number | null>(null);
  const drag = data?.controlPointDrag;

  const sourceIsHorizontal = isHorizontalPosition(sourcePosition);
  const targetIsHorizontal = isHorizontalPosition(targetPosition);
  const isCrossDirection = sourceIsHorizontal !== targetIsHorizontal;

  const source: Point = { x: sourceX, y: sourceY };
  const target: Point = { x: targetX, y: targetY };

  const points = data?.controlPointDraft?.position.points;
  const effectiveData = data && points ? { ...data, ...points } : data;

  const { controlPoints, path, handle1Position, handle2Position } =
    calculateEdgeGeometry(
      source,
      target,
      sourceIsHorizontal,
      isCrossDirection,
      effectiveData,
    );

  const geometry = useLatest({
    controlPoints,
    sourceIsHorizontal,
    isCrossDirection,
    screenToFlowPosition,
  });

  const handleMouseDown = (handleIndex: number) => (e: React.MouseEvent) => {
    if (!drag || e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    setDraggingHandle(handleIndex);
  };

  useLayoutEffect(() => {
    if (draggingHandle === null || !drag) return;

    let move: ControlPointMove | undefined;
    const cancel = () => setDraggingHandle(null);
    const handleMouseMove = (e: MouseEvent) => {
      if ((e.buttons & 1) === 0) return cancel();
      const {
        screenToFlowPosition,
        sourceIsHorizontal,
        isCrossDirection,
        controlPoints,
      } = geometry.current;
      const flowPosition = screenToFlowPosition({ x: e.clientX, y: e.clientY });
      const points = calculateNewControlPoints(
        flowPosition,
        draggingHandle,
        isCrossDirection,
        sourceIsHorizontal,
        move?.points ?? controlPoints,
      );

      const next = {
        points,
        handleIndex: draggingHandle,
        isCrossDirection,
        tableIds: [sourceId, targetId],
      };
      if (!move) drag.start(id, next);
      else drag.move(id, next);
      move = next;
    };

    const handleMouseUp = () => {
      setDraggingHandle(null);
      if (move && drag.isDragging(id)) drag.stop(id, move);
    };

    document.body.style.userSelect = 'none';
    window.addEventListener('blur', cancel);
    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);

    return () => {
      if (move) drag.cancelDrag(id);
      document.body.style.userSelect = '';
      window.removeEventListener('blur', cancel);
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };
  }, [draggingHandle, id, sourceId, targetId, drag, geometry]);

  const labelPosition: Point = isCrossDirection
    ? {
        x: sourceIsHorizontal
          ? controlPoints.controlPoint1.x
          : controlPoints.controlPoint2.x,
        y: sourceIsHorizontal
          ? controlPoints.controlPoint2.y
          : controlPoints.controlPoint1.y,
      }
    : handle1Position;

  return {
    path,
    handle1Position,
    handle2Position,
    labelPosition,
    draggingHandle,
    handleMouseDown,
  };
};
