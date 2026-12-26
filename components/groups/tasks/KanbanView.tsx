import {useState, useMemo} from 'react';
import {useTranslations} from 'next-intl';
import {
  DndContext,
  DragOverlay,
  closestCorners,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragStartEvent,
  DragOverEvent,
  DragEndEvent,
  defaultDropAnimationSideEffects
} from '@dnd-kit/core';
import {sortableKeyboardCoordinates} from '@dnd-kit/sortable';
import TaskColumn from './TaskColumn';
import TaskCard from './TaskCard';
import ListMotion from '@/components/ui/ListMotion';
import {Task, STATUSES, Sprint, taskKey} from './types';
import {translateTaskStatus} from '@/lib/i18n/tasks';
import {stableKeys} from '@/lib/utils/stableKeys';

export interface KanbanViewProps {
  tasks: Task[];
  /** What decides which tasks are listed (see `ListMotion`). */
  scope: string;
  isReloading: boolean;
  /** Tasks an action is running on, by `taskKey`. */
  busyKeys: ReadonlySet<string>;
  permissions: any;
  onTaskClick: (task: Task) => void;
  selectedTaskIds: string[];
  onToggleSelection: (taskId: string) => void;
  onModifyTaskSummary: (taskId: string, newSummary: string) => void;
  onTaskMove: (taskId: string, newStatus: string) => Promise<void>;
  sprintsById?: Record<string, Sprint>;
}

export default function KanbanView({
  tasks,
  scope,
  isReloading,
  busyKeys,
  permissions,
  onTaskClick,
  selectedTaskIds,
  onToggleSelection,
  onModifyTaskSummary,
  onTaskMove,
  sprintsById
}: KanbanViewProps) {
  const t = useTranslations('tasks');
  /** The board in the middle of a drag, with the card already in the column it is over. */
  const [draggedTasks, setDraggedTasks] = useState<Task[] | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const shownTasks = draggedTasks ?? tasks;

  const activeTask = useMemo(
    () => shownTasks.find((t) => t.id === activeId),
    [activeId, shownTasks]
  );

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 5,
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const handleDragStart = (event: DragStartEvent) => {
    setActiveId(event.active.id as string);
  };

  const handleDragOver = (event: DragOverEvent) => {
    const {active, over} = event;
    if (!over) return;

    const activeId = active.id as string;
    const overId = over.id as string;

    if (activeId === overId) return;

    const isActiveTask = active.data.current?.type === 'Task';
    const isOverTask = over.data.current?.type === 'Task';
    const isOverColumn = (STATUSES as readonly string[]).includes(overId);

    if (isActiveTask) {
      setDraggedTasks((current) => {
        const shown = current ?? tasks;
        const activeIndex = shown.findIndex((t) => t.id === activeId);
        let overIndex = -1;
        if (activeIndex === -1) return current;

        if (isOverTask) {
          overIndex = shown.findIndex((t) => t.id === overId);
          if (overIndex === -1) return current;
          // Same column reorder
          if (shown[activeIndex].status === shown[overIndex].status) {
             // For simple visual reorder
            const newTasks = [...shown];
            const [moved] = newTasks.splice(activeIndex, 1);
            newTasks.splice(overIndex, 0, moved);
            return newTasks;
          }
          // Cross column reorder
          const newTasks = [...shown];
          newTasks[activeIndex] = {...newTasks[activeIndex], status: shown[overIndex].status};
          const [moved] = newTasks.splice(activeIndex, 1);
          newTasks.splice(overIndex + (activeIndex < overIndex ? -1 : 0), 0, moved);
          return newTasks;
        }

        if (isOverColumn) {
          const newTasks = [...shown];
          newTasks[activeIndex] = {...newTasks[activeIndex], status: overId};
          return newTasks;
        }

        return current;
      });
    }
  };

  const stopDragging = () => {
    setActiveId(null);
    setDraggedTasks(null);
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    stopDragging();
    const {active, over} = event;
    if (!over) return;

    const task = tasks.find((t) => t.id === active.id);
    const destinationCol = (STATUSES as readonly string[]).includes(over.id as string)
      ? over.id as string
      : over.data.current?.task?.status;

    // Back in its own column there is nothing to save: the order inside a column is not kept.
    if (!task || !destinationCol || task.status === destinationCol) return;

    // Call upstream
    await onTaskMove(task.id, destinationCol);
  };

  const dropAnimationConfig = {
    sideEffects: defaultDropAnimationSideEffects({
      styles: { active: { opacity: '0.4' } },
    }),
  };

  const keys = stableKeys(tasks, taskKey);
  const motionIds = new Map(tasks.map((task, index) => [task.id, keys[index]]));
  // Column by column, as saved: a card glides to its place when it is dropped or its status changes, not while dragged.
  const savedOrder = STATUSES.flatMap((status) => tasks.flatMap((task, index) => (task.status === status ? keys[index] : [])));

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={handleDragStart}
      onDragOver={handleDragOver}
      onDragEnd={handleDragEnd}
      onDragCancel={stopDragging}
    >
      {/* Mobile: horizontal snap-scroll; Desktop: flex row */}
      <ListMotion
        ids={savedOrder}
        scope={scope}
        aria-busy={isReloading}
        className="flex gap-3 overflow-x-auto snap-x snap-mandatory pb-4 custom-scrollbar
                   lg:flex-1 lg:items-start lg:gap-4 lg:overflow-visible"
      >
        {STATUSES.map((status) => {
          const colTasks = shownTasks.filter((t) => t.status === status);
          return (
            <div
              key={status}
              className="min-w-[88vw] snap-start shrink-0 lg:min-w-0 lg:shrink-0"
            >
              <TaskColumn
                id={status}
                title={translateTaskStatus(t, status)}
                tasks={colTasks}
                motionIds={motionIds}
                busyKeys={busyKeys}
                wipLimit={status === 'IN_PROGRESS' ? 5 : undefined}
                permissions={permissions}
                onTaskClick={onTaskClick}
                selectedTaskIds={selectedTaskIds}
                onToggleSelection={onToggleSelection}
                onModifyTaskSummary={onModifyTaskSummary}
                sprintsById={sprintsById}
              />
            </div>
          );
        })}
      </ListMotion>

      <DragOverlay dropAnimation={dropAnimationConfig}>
        {activeTask ? (
          <div className="opacity-90 scale-105 pointer-events-none">
            <TaskCard
              task={activeTask}
              permissions={permissions}
              onClick={() => {}}
              isDragging
            />
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}
