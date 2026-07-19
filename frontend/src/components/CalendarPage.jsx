import React, { useEffect, useMemo, useState } from 'react';
import {
  createCalendarTask,
  deleteCalendarTask,
  fetchCalendarTasks,
  updateCalendarTask
} from '../services/calendarApi';

const VIEW_OPTIONS = ['Month', 'Week', 'Day'];
const PRIORITIES = ['Low', 'Medium', 'High', 'Urgent'];
const STATUSES = ['Not Started', 'In Progress', 'Completed', 'Blocked'];
const CATEGORIES = ['General', 'Finance', 'Operations', 'Review', 'Personal'];
const USERS = ['Unassigned', 'Shant', 'Analyst', 'Manager', 'Team'];
const REMINDERS = ['None', '5 minutes before', '15 minutes before', '1 hour before', '1 day before'];
const REPEATS = ['None', 'Daily', 'Weekly', 'Monthly'];
const COLORS = ['#0ea5e9', '#14b8a6', '#22c55e', '#f97316', '#ef4444', '#8b5cf6', '#64748b'];
const HOURS = Array.from({ length: 24 }, (_, index) => index);
const STORAGE_KEY = 'excel_app_calendar_tasks';

const priorityStyles = {
  Low: 'border-sky-200 bg-sky-50 text-sky-700',
  Medium: 'border-teal-200 bg-teal-50 text-teal-700',
  High: 'border-amber-200 bg-amber-50 text-amber-700',
  Urgent: 'border-rose-200 bg-rose-50 text-rose-700'
};

const defaultFilters = {
  category: 'all',
  priority: 'all',
  status: 'all',
  assignedUser: 'all'
};

export default function CalendarPage() {
  const [tasks, setTasks] = useState([]);
  const [view, setView] = useState('Month');
  const [cursorDate, setCursorDate] = useState(startOfDay(new Date()));
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState(defaultFilters);
  const [modalTask, setModalTask] = useState(null);
  const [modalMode, setModalMode] = useState('create');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [storageNotice, setStorageNotice] = useState('');

  const loadTasks = async () => {
    setLoading(true);
    setError('');
    setStorageNotice('');
    try {
      const nextTasks = await fetchCalendarTasks({
        search,
        ...filters
      });
      const normalizedTasks = mergeTasks(readStoredTasks().map(normalizeTask), nextTasks.map(normalizeTask));
      setTasks(normalizedTasks);
      writeStoredTasks(normalizedTasks);
    } catch (requestError) {
      const storedTasks = readStoredTasks().map(normalizeTask);
      setTasks(storedTasks);
      setStorageNotice('Showing saved local calendar tasks because the database API is unavailable.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTasks();
  }, []);

  const visibleTasks = useMemo(() => {
    const searchTerm = search.trim().toLowerCase();
    return tasks.filter((task) => {
      const matchesSearch = !searchTerm
        || [task.title, task.description, task.category, task.assignedUser].some((value) => String(value || '').toLowerCase().includes(searchTerm));
      const matchesCategory = filters.category === 'all' || task.category === filters.category;
      const matchesPriority = filters.priority === 'all' || task.priority === filters.priority;
      const matchesStatus = filters.status === 'all' || task.status === filters.status;
      const matchesUser = filters.assignedUser === 'all' || task.assignedUser === filters.assignedUser;
      return matchesSearch && matchesCategory && matchesPriority && matchesStatus && matchesUser;
    });
  }, [tasks, search, filters]);

  const today = startOfDay(new Date());
  const todayTasks = useMemo(() => visibleTasks.filter((task) => isSameDay(task.start, today)), [visibleTasks]);
  const upcomingTasks = useMemo(() => visibleTasks
    .filter((task) => task.start > endOfDay(today))
    .slice(0, 8), [visibleTasks]);
  const overdueTasks = useMemo(() => visibleTasks
    .filter((task) => task.end < new Date() && task.status !== 'Completed')
    .slice(0, 8), [visibleTasks]);

  const openCreateModal = (date = cursorDate, hour = 9) => {
    const start = setTime(startOfDay(date), hour, 0);
    const end = addMinutes(start, 60);
    setModalMode('create');
    setModalTask(buildFormTask({ start, end }));
  };

  const openEditModal = (task) => {
    setModalMode('edit');
    setModalTask(buildFormTask(task));
  };

  const closeModal = () => {
    if (!saving) {
      setModalTask(null);
    }
  };

  const saveTask = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    setStorageNotice('');
    try {
      const payload = toPayload(modalTask);
      const savedTask = modalMode === 'edit'
        ? await updateCalendarTask(modalTask.id, payload)
        : await createCalendarTask(payload);
      const normalized = normalizeTask(savedTask);
      setTasks((current) => modalMode === 'edit'
        ? current.map((task) => task.id === normalized.id ? normalized : task)
        : [...current, normalized]);
      upsertStoredTask(normalized);
      setModalTask(null);
    } catch (requestError) {
      const localTask = normalizeTask({
        ...modalTask,
        id: modalMode === 'edit' ? modalTask.id : createLocalId(),
        ...toPayload(modalTask)
      });
      setTasks((current) => modalMode === 'edit'
        ? current.map((task) => task.id === localTask.id ? localTask : task)
        : [...current, localTask]);
      upsertStoredTask(localTask);
      setStorageNotice('Task saved locally. Start the backend and MySQL to sync future calendar changes to the database.');
      setModalTask(null);
    } finally {
      setSaving(false);
    }
  };

  const removeTask = async () => {
    if (!modalTask?.id) {
      return;
    }

    setSaving(true);
    setError('');
    setStorageNotice('');
    try {
      await deleteCalendarTask(modalTask.id);
      setTasks((current) => current.filter((task) => task.id !== modalTask.id));
      deleteStoredTask(modalTask.id);
      setModalTask(null);
    } catch (requestError) {
      setTasks((current) => current.filter((task) => task.id !== modalTask.id));
      deleteStoredTask(modalTask.id);
      setStorageNotice('Task deleted locally. The database API is unavailable, so the remote copy could not be updated.');
      setModalTask(null);
    } finally {
      setSaving(false);
    }
  };

  const persistTaskTime = async (task, nextStart, nextEnd) => {
    const updatedTask = {
      ...task,
      start: nextStart,
      end: nextEnd,
      startDateTime: toLocalDateTimeValue(nextStart),
      endDateTime: toLocalDateTimeValue(nextEnd)
    };
    setTasks((current) => current.map((item) => item.id === task.id ? updatedTask : item));
    upsertStoredTask(updatedTask);

    try {
      const savedTask = await updateCalendarTask(task.id, toPayload(buildFormTask(updatedTask)));
      const normalized = normalizeTask(savedTask);
      setTasks((current) => current.map((item) => item.id === normalized.id ? normalized : item));
      upsertStoredTask(normalized);
    } catch (requestError) {
      setStorageNotice('Task timing saved locally. The database API is unavailable.');
    }
  };

  const changeRange = (direction) => {
    const amount = direction === 'next' ? 1 : -1;
    if (view === 'Month') {
      setCursorDate(addMonths(cursorDate, amount));
    } else if (view === 'Week') {
      setCursorDate(addDays(cursorDate, amount * 7));
    } else {
      setCursorDate(addDays(cursorDate, amount));
    }
  };

  const periodLabel = getPeriodLabel(cursorDate, view);

  return (
    <div className="mx-auto flex w-full max-w-[92rem] flex-col gap-5">
      <section className="overflow-hidden rounded-[2rem] border border-white/70 bg-white/80 p-4 shadow-glow backdrop-blur-xl">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-sky-200 bg-sky-50 px-3 py-1 text-xs font-semibold uppercase text-sky-700">Calendar</span>
              <span className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">{visibleTasks.length} tasks</span>
            </div>
            <h1 className="mt-3 text-3xl font-bold text-slate-950">{periodLabel}</h1>
          </div>

          <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
            <div className="inline-flex rounded-2xl bg-slate-100 p-1">
              {VIEW_OPTIONS.map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setView(option)}
                  className={`rounded-xl px-4 py-2 text-sm font-semibold transition ${view === option ? 'bg-slate-950 text-white shadow' : 'text-slate-600 hover:bg-white'}`}
                >
                  {option}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => setCursorDate(today)} className="rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">Today</button>
              <button type="button" onClick={() => changeRange('previous')} className="rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">Previous</button>
              <button type="button" onClick={() => changeRange('next')} className="rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">Next</button>
              <button type="button" onClick={loadTasks} className="rounded-2xl border border-sky-200 bg-sky-50 px-4 py-2.5 text-sm font-semibold text-sky-700 hover:bg-sky-100">Search</button>
              <button type="button" onClick={() => openCreateModal(cursorDate)} className="rounded-2xl bg-slate-950 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800">Add Task</button>
            </div>
          </div>
        </div>

        <div className="mt-4 grid gap-3 lg:grid-cols-[1.2fr_repeat(4,minmax(0,0.7fr))]">
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                loadTasks();
              }
            }}
            placeholder="Search tasks"
            className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none transition focus:border-sky-400"
          />
          <FilterSelect label="Category" value={filters.category} options={CATEGORIES} onChange={(value) => setFilters((current) => ({ ...current, category: value }))} />
          <FilterSelect label="Priority" value={filters.priority} options={PRIORITIES} onChange={(value) => setFilters((current) => ({ ...current, priority: value }))} />
          <FilterSelect label="Status" value={filters.status} options={STATUSES} onChange={(value) => setFilters((current) => ({ ...current, status: value }))} />
          <FilterSelect label="Assigned User" value={filters.assignedUser} options={USERS} onChange={(value) => setFilters((current) => ({ ...current, assignedUser: value }))} />
        </div>

        {error ? <div className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">{error}</div> : null}
        {storageNotice ? <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-700">{storageNotice}</div> : null}
      </section>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_21rem]">
        <section className="min-h-[42rem] overflow-hidden rounded-[2rem] border border-white/70 bg-white/90 shadow-glow backdrop-blur-xl">
          {loading ? (
            <div className="grid h-[42rem] place-items-center text-sm font-semibold text-slate-500">Loading calendar tasks...</div>
          ) : view === 'Month' ? (
            <MonthView cursorDate={cursorDate} tasks={visibleTasks} onDateClick={openCreateModal} onTaskClick={openEditModal} />
          ) : (
            <TimeGridView
              view={view}
              cursorDate={cursorDate}
              tasks={visibleTasks}
              onSlotClick={openCreateModal}
              onTaskClick={openEditModal}
              onTaskTimeChange={persistTaskTime}
            />
          )}
        </section>

        <CalendarSidebar todayTasks={todayTasks} upcomingTasks={upcomingTasks} overdueTasks={overdueTasks} onTaskClick={openEditModal} />
      </div>

      {modalTask ? (
        <TaskModal
          mode={modalMode}
          task={modalTask}
          saving={saving}
          onChange={setModalTask}
          onClose={closeModal}
          onSave={saveTask}
          onDelete={removeTask}
        />
      ) : null}
    </div>
  );
}

function MonthView({ cursorDate, tasks, onDateClick, onTaskClick }) {
  const monthStart = startOfMonth(cursorDate);
  const gridStart = startOfWeek(monthStart);
  const days = Array.from({ length: 42 }, (_, index) => addDays(gridStart, index));

  return (
    <div className="grid h-full min-h-[42rem] grid-rows-[auto_1fr]">
      <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50">
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => (
          <div key={day} className="px-3 py-3 text-xs font-bold uppercase text-slate-500">{day}</div>
        ))}
      </div>
      <div className="grid grid-cols-7 grid-rows-6">
        {days.map((day) => {
          const dayTasks = tasks.filter((task) => isSameDay(task.start, day));
          const isCurrentMonth = day.getMonth() === cursorDate.getMonth();
          return (
            <button
              key={day.toISOString()}
              type="button"
              onClick={() => onDateClick(day)}
              className={`group flex min-h-[7rem] flex-col border-b border-r border-slate-100 p-2 text-left transition hover:bg-sky-50/70 ${isCurrentMonth ? 'bg-white' : 'bg-slate-50/60 text-slate-400'}`}
            >
              <span className={`grid h-7 w-7 place-items-center rounded-full text-sm font-bold ${isSameDay(day, new Date()) ? 'bg-slate-950 text-white' : 'text-slate-700 group-hover:bg-white'}`}>
                {day.getDate()}
              </span>
              <div className="mt-2 flex flex-col gap-1 overflow-hidden">
                {dayTasks.slice(0, 4).map((task) => (
                  <span
                    key={task.id}
                    role="button"
                    tabIndex={0}
                    onClick={(event) => {
                      event.stopPropagation();
                      onTaskClick(task);
                    }}
                    className="truncate rounded-lg px-2 py-1 text-xs font-semibold text-white shadow-sm"
                    style={{ backgroundColor: task.color }}
                  >
                    {formatTime(task.start)} {task.title}
                  </span>
                ))}
                {dayTasks.length > 4 ? <span className="text-xs font-semibold text-slate-500">+{dayTasks.length - 4} more</span> : null}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function TimeGridView({ view, cursorDate, tasks, onSlotClick, onTaskClick, onTaskTimeChange }) {
  const days = view === 'Week'
    ? Array.from({ length: 7 }, (_, index) => addDays(startOfWeek(cursorDate), index))
    : [cursorDate];

  return (
    <div className="grid h-full min-h-[42rem] grid-rows-[auto_1fr]">
      <div className="grid border-b border-slate-200 bg-slate-50" style={{ gridTemplateColumns: `4rem repeat(${days.length}, minmax(0, 1fr))` }}>
        <div />
        {days.map((day) => (
          <div key={day.toISOString()} className="px-3 py-3">
            <div className="text-xs font-bold uppercase text-slate-500">{formatWeekday(day)}</div>
            <div className={`mt-1 grid h-9 w-9 place-items-center rounded-full text-sm font-bold ${isSameDay(day, new Date()) ? 'bg-slate-950 text-white' : 'text-slate-900'}`}>{day.getDate()}</div>
          </div>
        ))}
      </div>

      <div className="overflow-auto">
        <div className="grid min-h-[72rem]" style={{ gridTemplateColumns: `4rem repeat(${days.length}, minmax(10rem, 1fr))` }}>
          <div className="border-r border-slate-100 bg-slate-50/80">
            {HOURS.map((hour) => (
              <div key={hour} className="h-12 border-b border-slate-100 pr-2 text-right text-[11px] font-semibold text-slate-400">{formatHour(hour)}</div>
            ))}
          </div>
          {days.map((day) => (
            <DayColumn
              key={day.toISOString()}
              day={day}
              tasks={tasks.filter((task) => isSameDay(task.start, day))}
              onSlotClick={onSlotClick}
              onTaskClick={onTaskClick}
              onTaskTimeChange={onTaskTimeChange}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

function DayColumn({ day, tasks, onSlotClick, onTaskClick, onTaskTimeChange }) {
  const sortedTasks = [...tasks].sort((a, b) => a.start - b.start);

  return (
    <div className="relative border-r border-slate-100 bg-white">
      {HOURS.map((hour) => (
        <button
          key={hour}
          type="button"
          onClick={() => onSlotClick(day, hour)}
          className="block h-12 w-full border-b border-slate-100 transition hover:bg-sky-50/60"
          aria-label={`Add task at ${formatHour(hour)}`}
        />
      ))}

      {sortedTasks.map((task, index) => {
        const top = minutesFromStartOfDay(task.start) * 0.8;
        const height = Math.max(32, differenceInMinutes(task.end, task.start) * 0.8);
        const width = sortedTasks.length > 1 ? '92%' : '96%';
        const left = sortedTasks.length > 1 ? `${4 + (index % 2) * 4}%` : '2%';
        return (
          <DraggableTask
            key={task.id}
            task={task}
            top={top}
            left={left}
            width={width}
            height={height}
            onTaskClick={onTaskClick}
            onTaskTimeChange={onTaskTimeChange}
          />
        );
      })}
    </div>
  );
}

function DraggableTask({ task, top, left, width, height, onTaskClick, onTaskTimeChange }) {
  const startInteraction = (event, mode) => {
    event.preventDefault();
    event.stopPropagation();
    const startY = event.clientY;
    const originalStart = task.start;
    const originalEnd = task.end;

    const handlePointerUp = (pointerEvent) => {
      const deltaMinutes = Math.round(((pointerEvent.clientY - startY) / 0.8) / 15) * 15;
      let nextStart = originalStart;
      let nextEnd = originalEnd;
      if (mode === 'move') {
        nextStart = addMinutes(originalStart, deltaMinutes);
        nextEnd = addMinutes(originalEnd, deltaMinutes);
      } else {
        nextEnd = addMinutes(originalEnd, deltaMinutes);
        if (differenceInMinutes(nextEnd, originalStart) < 15) {
          nextEnd = addMinutes(originalStart, 15);
        }
      }

      document.removeEventListener('pointerup', handlePointerUp);
      onTaskTimeChange(task, nextStart, nextEnd);
    };

    document.addEventListener('pointerup', handlePointerUp, { once: true });
  };

  return (
    <div
      className="absolute overflow-hidden rounded-xl border border-white/50 p-2 text-white shadow-lg transition duration-200 hover:translate-y-[-1px] hover:shadow-xl"
      style={{ top, left, width, height, backgroundColor: task.color }}
    >
      <button type="button" onPointerDown={(event) => startInteraction(event, 'move')} onClick={() => onTaskClick(task)} className="h-full w-full cursor-move text-left">
        <div className="truncate text-xs font-bold">{task.title}</div>
        <div className="mt-0.5 truncate text-[11px] opacity-90">{formatTime(task.start)} - {formatTime(task.end)}</div>
        <div className="mt-1 inline-flex rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-semibold">{task.priority}</div>
      </button>
      <button
        type="button"
        onPointerDown={(event) => startInteraction(event, 'resize')}
        className="absolute inset-x-2 bottom-1 h-2 cursor-ns-resize rounded-full bg-white/45"
        aria-label="Resize task"
      />
    </div>
  );
}

function CalendarSidebar({ todayTasks, upcomingTasks, overdueTasks, onTaskClick }) {
  return (
    <aside className="flex flex-col gap-4">
      <TaskListPanel title="Today's Tasks" tasks={todayTasks} emptyText="No tasks for today." onTaskClick={onTaskClick} />
      <TaskListPanel title="Upcoming Tasks" tasks={upcomingTasks} emptyText="No upcoming tasks." onTaskClick={onTaskClick} />
      <TaskListPanel title="Overdue Tasks" tasks={overdueTasks} emptyText="No overdue tasks." onTaskClick={onTaskClick} urgent />
    </aside>
  );
}

function TaskListPanel({ title, tasks, emptyText, onTaskClick, urgent }) {
  return (
    <section className="rounded-[1.75rem] border border-white/70 bg-white/85 p-4 shadow-glow backdrop-blur-xl">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-bold text-slate-950">{title}</h2>
        <span className={`rounded-full px-2 py-1 text-xs font-bold ${urgent ? 'bg-rose-50 text-rose-700' : 'bg-slate-100 text-slate-600'}`}>{tasks.length}</span>
      </div>
      <div className="mt-3 flex flex-col gap-2">
        {tasks.length === 0 ? (
          <p className="rounded-2xl bg-slate-50 px-3 py-4 text-sm text-slate-500">{emptyText}</p>
        ) : tasks.map((task) => (
          <button key={task.id} type="button" onClick={() => onTaskClick(task)} className="rounded-2xl border border-slate-100 bg-white p-3 text-left shadow-sm transition hover:border-sky-200 hover:bg-sky-50/60">
            <div className="flex items-start gap-2">
              <span className="mt-1 h-3 w-3 rounded-full" style={{ backgroundColor: task.color }} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-bold text-slate-900">{task.title}</div>
                <div className="mt-1 text-xs text-slate-500">{formatDateShort(task.start)} · {formatTime(task.start)}</div>
                <span className={`mt-2 inline-flex rounded-full border px-2 py-0.5 text-[10px] font-bold ${priorityStyles[task.priority] || priorityStyles.Medium}`}>{task.priority}</span>
              </div>
            </div>
          </button>
        ))}
      </div>
    </section>
  );
}

function TaskModal({ mode, task, saving, onChange, onClose, onSave, onDelete }) {
  const updateField = (field, value) => onChange({ ...task, [field]: value });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto px-4 py-8">
      <button type="button" className="fixed inset-0 bg-slate-950/70 backdrop-blur-md" onClick={onClose} aria-label="Close task dialog" />
      <form onSubmit={onSave} className="relative w-full max-w-3xl overflow-hidden rounded-[2rem] border border-white/10 bg-white shadow-[0_35px_120px_rgba(2,6,23,0.45)]">
        <div className="border-b border-slate-100 bg-slate-950 px-6 py-5 text-white">
          <p className="text-xs font-semibold uppercase text-slate-400">{mode === 'edit' ? 'Edit task' : 'Add task'}</p>
          <h2 className="mt-1 text-2xl font-bold">{mode === 'edit' ? task.title || 'Calendar task' : 'Create calendar task'}</h2>
        </div>

        <div className="grid gap-4 p-6 md:grid-cols-2">
          <label className="md:col-span-2 text-sm font-semibold text-slate-700">
            Title
            <input required value={task.title} onChange={(event) => updateField('title', event.target.value)} className="mt-2 w-full rounded-2xl border border-slate-200 px-4 py-3 outline-none focus:border-sky-400" />
          </label>
          <label className="md:col-span-2 text-sm font-semibold text-slate-700">
            Description
            <textarea value={task.description} onChange={(event) => updateField('description', event.target.value)} rows={3} className="mt-2 w-full resize-none rounded-2xl border border-slate-200 px-4 py-3 outline-none focus:border-sky-400" />
          </label>
          <SelectField label="Category" value={task.category} options={CATEGORIES} onChange={(value) => updateField('category', value)} />
          <SelectField label="Priority" value={task.priority} options={PRIORITIES} onChange={(value) => updateField('priority', value)} />
          <label className="text-sm font-semibold text-slate-700">
            Start Date & Time
            <input type="datetime-local" required value={task.startDateTime} onChange={(event) => updateField('startDateTime', event.target.value)} className="mt-2 w-full rounded-2xl border border-slate-200 px-4 py-3 outline-none focus:border-sky-400" />
          </label>
          <label className="text-sm font-semibold text-slate-700">
            End Date & Time
            <input type="datetime-local" required value={task.endDateTime} onChange={(event) => updateField('endDateTime', event.target.value)} className="mt-2 w-full rounded-2xl border border-slate-200 px-4 py-3 outline-none focus:border-sky-400" />
          </label>
          <SelectField label="Reminder" value={task.reminder} options={REMINDERS} onChange={(value) => updateField('reminder', value)} />
          <SelectField label="Repeat" value={task.repeatRule} options={REPEATS} onChange={(value) => updateField('repeatRule', value)} />
          <SelectField label="Status" value={task.status} options={STATUSES} onChange={(value) => updateField('status', value)} />
          <SelectField label="Assigned User" value={task.assignedUser} options={USERS} onChange={(value) => updateField('assignedUser', value)} />
          <div className="md:col-span-2">
            <div className="text-sm font-semibold text-slate-700">Color</div>
            <div className="mt-2 flex flex-wrap gap-2">
              {COLORS.map((color) => (
                <button key={color} type="button" onClick={() => updateField('color', color)} className={`h-9 w-9 rounded-full ring-offset-2 transition ${task.color === color ? 'ring-2 ring-slate-950' : 'ring-1 ring-slate-200'}`} style={{ backgroundColor: color }} aria-label={`Use color ${color}`} />
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-col-reverse gap-3 border-t border-slate-100 bg-slate-50 px-6 py-4 sm:flex-row sm:justify-between">
          <div>
            {mode === 'edit' ? (
              <button type="button" onClick={onDelete} disabled={saving} className="rounded-2xl border border-rose-200 bg-white px-5 py-3 text-sm font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-60">Delete</button>
            ) : null}
          </div>
          <div className="flex flex-col-reverse gap-3 sm:flex-row">
            <button type="button" onClick={onClose} disabled={saving} className="rounded-2xl border border-slate-200 bg-white px-5 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60">Cancel</button>
            <button type="submit" disabled={saving} className="rounded-2xl bg-slate-950 px-5 py-3 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60">{saving ? 'Saving...' : 'Save task'}</button>
          </div>
        </div>
      </form>
    </div>
  );
}

function FilterSelect({ label, value, options, onChange }) {
  return (
    <label className="text-xs font-bold uppercase text-slate-500">
      {label}
      <select value={value} onChange={(event) => onChange(event.target.value)} className="mt-1 w-full rounded-2xl border border-slate-200 bg-white px-3 py-3 text-sm normal-case text-slate-900 outline-none focus:border-sky-400">
        <option value="all">All</option>
        {options.map((option) => <option key={option} value={option}>{option}</option>)}
      </select>
    </label>
  );
}

function SelectField({ label, value, options, onChange }) {
  return (
    <label className="text-sm font-semibold text-slate-700">
      {label}
      <select value={value} onChange={(event) => onChange(event.target.value)} className="mt-2 w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-slate-900 outline-none focus:border-sky-400">
        {options.map((option) => <option key={option} value={option}>{option}</option>)}
      </select>
    </label>
  );
}

function normalizeTask(task) {
  const startDateTime = task.startDateTime || toLocalDateTimeValue(task.start || new Date());
  const endDateTime = task.endDateTime || toLocalDateTimeValue(task.end || addMinutes(parseLocalDateTime(startDateTime), 60));

  return {
    ...task,
    id: Number(task.id),
    startDateTime,
    endDateTime,
    start: parseLocalDateTime(startDateTime),
    end: parseLocalDateTime(endDateTime),
    category: task.category || 'General',
    priority: task.priority || 'Medium',
    reminder: task.reminder || 'None',
    repeatRule: task.repeatRule || 'None',
    status: task.status || 'Not Started',
    color: task.color || '#0ea5e9',
    assignedUser: task.assignedUser || 'Unassigned'
  };
}

function readStoredTasks() {
  try {
    const rawValue = window.localStorage.getItem(STORAGE_KEY);
    if (!rawValue) {
      return [];
    }

    const parsedValue = JSON.parse(rawValue);
    return Array.isArray(parsedValue) ? parsedValue : [];
  } catch (error) {
    return [];
  }
}

function writeStoredTasks(tasks) {
  try {
    const serializableTasks = tasks.map((task) => toStoredTask(normalizeTask(task)));
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(serializableTasks));
  } catch (error) {
    // Local persistence is best effort; the UI still keeps the in-memory task.
  }
}

function upsertStoredTask(task) {
  const normalized = normalizeTask(task);
  const storedTasks = readStoredTasks().filter((item) => Number(item.id) !== normalized.id);
  storedTasks.push(toStoredTask(normalized));
  writeStoredTasks(storedTasks);
}

function mergeTasks(localTasks, remoteTasks) {
  const merged = new Map();
  localTasks.forEach((task) => {
    merged.set(Number(task.id), normalizeTask(task));
  });
  remoteTasks.forEach((task) => {
    merged.set(Number(task.id), normalizeTask(task));
  });
  return Array.from(merged.values()).sort((left, right) => left.start - right.start);
}

function deleteStoredTask(id) {
  const storedTasks = readStoredTasks().filter((item) => Number(item.id) !== Number(id));
  writeStoredTasks(storedTasks);
}

function toStoredTask(task) {
  return {
    id: Number(task.id),
    title: task.title || '',
    description: task.description || '',
    category: task.category || 'General',
    priority: task.priority || 'Medium',
    startDateTime: task.startDateTime || toLocalDateTimeValue(task.start),
    endDateTime: task.endDateTime || toLocalDateTimeValue(task.end),
    reminder: task.reminder || 'None',
    repeatRule: task.repeatRule || 'None',
    status: task.status || 'Not Started',
    color: task.color || '#0ea5e9',
    assignedUser: task.assignedUser || 'Unassigned'
  };
}

function createLocalId() {
  return Date.now();
}

function buildFormTask(task) {
  const start = task.start || parseLocalDateTime(task.startDateTime);
  const end = task.end || parseLocalDateTime(task.endDateTime);
  return {
    id: task.id,
    title: task.title || '',
    description: task.description || '',
    category: task.category || 'General',
    priority: task.priority || 'Medium',
    startDateTime: toLocalDateTimeValue(start),
    endDateTime: toLocalDateTimeValue(end),
    reminder: task.reminder || 'None',
    repeatRule: task.repeatRule || 'None',
    status: task.status || 'Not Started',
    color: task.color || '#0ea5e9',
    assignedUser: task.assignedUser || 'Unassigned'
  };
}

function toPayload(task) {
  return {
    title: task.title,
    description: task.description,
    category: task.category,
    priority: task.priority,
    startDateTime: task.startDateTime,
    endDateTime: task.endDateTime,
    reminder: task.reminder,
    repeatRule: task.repeatRule,
    status: task.status,
    color: task.color,
    assignedUser: task.assignedUser
  };
}

function parseLocalDateTime(value) {
  return value ? new Date(value) : new Date();
}

function toLocalDateTimeValue(date) {
  const value = new Date(date);
  value.setMinutes(value.getMinutes() - value.getTimezoneOffset());
  return value.toISOString().slice(0, 16);
}

function getPeriodLabel(date, view) {
  if (view === 'Month') {
    return date.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  }

  if (view === 'Week') {
    const start = startOfWeek(date);
    const end = addDays(start, 6);
    return `${formatDateShort(start)} - ${formatDateShort(end)}`;
  }

  return date.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
}

function formatWeekday(date) {
  return date.toLocaleDateString(undefined, { weekday: 'short' });
}

function formatDateShort(date) {
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function formatTime(date) {
  return date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

function formatHour(hour) {
  return setTime(new Date(), hour, 0).toLocaleTimeString(undefined, { hour: 'numeric' });
}

function startOfDay(date) {
  const next = new Date(date);
  next.setHours(0, 0, 0, 0);
  return next;
}

function endOfDay(date) {
  const next = startOfDay(date);
  next.setHours(23, 59, 59, 999);
  return next;
}

function startOfWeek(date) {
  const next = startOfDay(date);
  next.setDate(next.getDate() - next.getDay());
  return next;
}

function startOfMonth(date) {
  const next = startOfDay(date);
  next.setDate(1);
  return next;
}

function addDays(date, days) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function addMonths(date, months) {
  const next = new Date(date);
  next.setMonth(next.getMonth() + months);
  return next;
}

function addMinutes(date, minutes) {
  const next = new Date(date);
  next.setMinutes(next.getMinutes() + minutes);
  return next;
}

function setTime(date, hour, minute) {
  const next = new Date(date);
  next.setHours(hour, minute, 0, 0);
  return next;
}

function isSameDay(left, right) {
  return startOfDay(left).getTime() === startOfDay(right).getTime();
}

function minutesFromStartOfDay(date) {
  return date.getHours() * 60 + date.getMinutes();
}

function differenceInMinutes(end, start) {
  return Math.round((end.getTime() - start.getTime()) / 60000);
}
