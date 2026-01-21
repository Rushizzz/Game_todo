import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import * as Notifications from 'expo-notifications';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { Difficulty, GameState, Task } from '../types/game';
import { calculateLevelFromXp } from '../utils/leveling';

interface GameActions {
    addTask: (task: Omit<Task, 'id' | 'createdAt' | 'completed'>) => void;
    updateTask: (taskId: string, updates: Partial<Task>) => void;
    completeTask: (taskId: string) => { levelUp: boolean };
    uncompleteTask: (taskId: string) => void;
    deleteTask: (taskId: string) => void;
    damagePlayer: (amount: number) => void;
    healPlayer: (amount: number) => void;
    checkDailyReset: () => void;
    resetGame: () => void;
    setUserName: (name: string) => void;
    addAttribute: (name: string, color: string, icon?: string) => void;
    deleteAttribute: (id: string, options?: { transferTo?: string }) => void;
}

const INITIAL_STATE: Omit<GameState, 'tasks'> = {
    attributes: {
        intelligence: { id: 'intelligence', name: 'intelligence', level: 1, xp: 0, totalXp: 0, color: '#2196F3', isCustom: false },
        strength: { id: 'strength', name: 'strength', level: 1, xp: 0, totalXp: 0, color: '#F44336', isCustom: false },
        love: { id: 'love', name: 'love', level: 1, xp: 0, totalXp: 0, color: '#E91E63', isCustom: false },
        network: { id: 'network', name: 'network', level: 1, xp: 0, totalXp: 0, color: '#9C27B0', isCustom: false },
        family: { id: 'family', name: 'family', level: 1, xp: 0, totalXp: 0, color: '#4CAF50', isCustom: false },
    },
    hp: 100,
    maxHp: 100,
    userName: 'Hunter',
    history: [],
    lastLogin: Date.now(),
};

const XP_REWARDS: Record<Difficulty, number> = {
    trivial: 50,
    easy: 100,
    medium: 250,
    hard: 500,
    epic: 1000,
};

export const useGameStore = create<GameState & GameActions>()(
    persist(
        (set, get) => ({
            ...INITIAL_STATE,
            tasks: [],

            addTask: (taskData) => {
                const newTask: Task = {
                    id: Math.random().toString(36).substring(7),
                    createdAt: Date.now(),
                    completed: false,
                    ...taskData,
                };
                if (newTask.enableNotification && newTask.reminderTime) {
                    scheduleTaskNotification(newTask).then(id => {
                        if (id) {
                            set(state => ({
                                tasks: state.tasks.map(t => t.id === newTask.id ? { ...t, notificationId: id } : t)
                            }));
                        }
                    });
                }
                set((state) => ({ tasks: [newTask, ...state.tasks] }));
            },

            updateTask: (taskId, updates) => {
                const state = get();
                const task = state.tasks.find(t => t.id === taskId);

                // Cancel old notification if it exists (and if we are changing notification settings)
                if (task?.notificationId && (updates.enableNotification === false || updates.reminderTime !== task.reminderTime)) {
                    Notifications.cancelScheduledNotificationAsync(task.notificationId);
                    updates.notificationId = undefined;
                }

                // Schedule new notification
                if (updates.enableNotification && updates.reminderTime) {
                    // We need the merged task to schedule correctly
                    const mergedTask = { ...task, ...updates } as Task;
                    scheduleTaskNotification(mergedTask).then(id => {
                        if (id) {
                            set(s => ({
                                tasks: s.tasks.map(t => t.id === taskId ? { ...t, notificationId: id } : t)
                            }));
                        }
                    });
                }

                set((state) => ({
                    tasks: state.tasks.map(t => t.id === taskId ? { ...t, ...updates } : t)
                }));
            },

            completeTask: (taskId) => {
                const state = get();
                const taskIndex = state.tasks.findIndex((t) => t.id === taskId);
                if (taskIndex === -1) return { levelUp: false };

                const task = state.tasks[taskIndex];
                if (task.completed) return { levelUp: false };

                const xpGain = XP_REWARDS[task.difficulty];
                let levelUp = false;

                const attr = state.attributes[task.attribute];
                if (!attr) {
                    console.warn(`Attribute ${task.attribute} not found for task ${task.id}`);
                    // Optionally unassign attribute or just do nothing for leveling
                    // Mark completed anyway? Or fail? 
                    // Let's mark completed but no XP gain if attribute missing
                    const updatedTasks = [...state.tasks];
                    updatedTasks[taskIndex] = { ...task, completed: true, completedAt: Date.now() };
                    set({ tasks: updatedTasks });
                    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                    return { levelUp: false };
                }
                const newTotalXp = attr.totalXp + xpGain;
                const newLevel = calculateLevelFromXp(newTotalXp);

                if (newLevel > attr.level) {
                    levelUp = true;
                }

                const newAttributes = {
                    ...state.attributes,
                    [task.attribute]: {
                        ...attr,
                        totalXp: newTotalXp,
                        xp: newTotalXp,
                        level: newLevel,
                    },
                };

                if (task.attributeSecondary) {
                    const attr2 = state.attributes[task.attributeSecondary];
                    const xp2 = Math.floor(xpGain * 0.5);
                    const newTotalXp2 = attr2.totalXp + xp2;
                    const newLevel2 = calculateLevelFromXp(newTotalXp2);
                    if (newLevel2 > attr2.level) levelUp = true;

                    newAttributes[task.attributeSecondary] = {
                        ...attr2,
                        totalXp: newTotalXp2,
                        xp: newTotalXp2,
                        level: newLevel2,
                    };
                }

                const updatedTasks = [...state.tasks];

                if (task.notificationId) {
                    Notifications.cancelScheduledNotificationAsync(task.notificationId);
                }

                updatedTasks[taskIndex] = { ...task, completed: true, completedAt: Date.now(), notificationId: undefined };

                set((state) => ({
                    tasks: updatedTasks,
                    attributes: newAttributes,
                }));

                Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                return { levelUp };
            },

            uncompleteTask: (taskId) => {
                const state = get();
                const taskIndex = state.tasks.findIndex((t) => t.id === taskId);
                if (taskIndex === -1) return;

                const task = state.tasks[taskIndex];
                if (!task.completed) return;

                const xpGain = XP_REWARDS[task.difficulty];

                const attr = state.attributes[task.attribute];
                // Prevent negative XP
                const newTotalXp = Math.max(0, attr.totalXp - xpGain);
                const newLevel = calculateLevelFromXp(newTotalXp);

                const newAttributes = {
                    ...state.attributes,
                    [task.attribute]: {
                        ...attr,
                        totalXp: newTotalXp,
                        xp: newTotalXp,
                        level: newLevel,
                    },
                };

                if (task.attributeSecondary) {
                    const attr2 = state.attributes[task.attributeSecondary];
                    const xp2 = Math.floor(xpGain * 0.5);
                    const newTotalXp2 = Math.max(0, attr2.totalXp - xp2);
                    const newLevel2 = calculateLevelFromXp(newTotalXp2);

                    newAttributes[task.attributeSecondary] = {
                        ...attr2,
                        totalXp: newTotalXp2,
                        xp: newTotalXp2,
                        level: newLevel2,
                    };
                }

                const updatedTasks = [...state.tasks];
                updatedTasks[taskIndex] = { ...task, completed: false, completedAt: undefined };

                set((state) => ({
                    tasks: updatedTasks,
                    attributes: newAttributes,
                }));

                Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
            },

            deleteTask: (taskId) => {
                const task = get().tasks.find(t => t.id === taskId);
                if (task?.notificationId) {
                    Notifications.cancelScheduledNotificationAsync(task.notificationId);
                }
                set((state) => ({ tasks: state.tasks.filter((t) => t.id !== taskId) }));
            },

            damagePlayer: (amount) => {
                set((state) => {
                    const newHp = Math.max(0, state.hp - amount);
                    if (newHp === 0) {
                        // Death logic could go here
                    }
                    return { hp: newHp };
                });
            },

            healPlayer: (amount) => {
                set((state) => ({ hp: Math.min(state.maxHp, state.hp + amount) }));
            },

            checkDailyReset: () => {
                const state = get();
                const lastDate = new Date(state.lastLogin).toDateString();
                const today = new Date().toDateString();

                if (lastDate !== today) {
                    const currentDayIndex = new Date().getDay(); // 0 = Sunday, 6 = Saturday

                    const resetTasks = state.tasks.map(t => {
                        // Check if it's a daily task OR if it's scheduled for today
                        const isScheduledForToday = t.scheduledDays?.includes(currentDayIndex);

                        if (t.isDaily || isScheduledForToday) {
                            // Re-schedule notification for today if enabled
                            if (t.enableNotification && t.reminderTime) {
                                scheduleTaskNotification(t).then(id => {
                                    // This is async, so we might need a better way to update state if looking at accurate IDs is critical.
                                    // For now, simply knowing it is scheduled is enough, but we update store if we can.
                                    // NOTE: In state transition, async updates are tricky.
                                    // We might just fire and forget here or use a separate effect.
                                    if (id) {
                                        useGameStore.setState(s => ({
                                            tasks: s.tasks.map(curr => curr.id === t.id ? { ...curr, notificationId: id } : curr)
                                        }))
                                    }
                                });
                            }
                            return { ...t, completed: false, completedAt: undefined };
                        }
                        return t;
                    });

                    set({ tasks: resetTasks, lastLogin: Date.now() });
                }
            },

            setUserName: (name) => set({ userName: name }),

            addAttribute: (name, color, icon) => {
                const id = name.toLowerCase().replace(/\s+/g, '-');
                set((state) => {
                    if (state.attributes[id]) return state; // Already exists

                    // Limit check: User requested max 5 attributes? Or max 5 CUSTOM?
                    // Assuming Max 5 Custom for now to allow Defaults + Custom.
                    // If total max 5, we should check Object.keys(state.attributes).length >= 5
                    const customCount = Object.values(state.attributes).filter(a => a.isCustom).length;
                    if (customCount >= 5) {
                        alert("Max 5 custom attributes allowed.");
                        return state;
                    }

                    return {
                        attributes: {
                            ...state.attributes,
                            [id]: {
                                id,
                                name,
                                level: 1,
                                xp: 0,
                                totalXp: 0,
                                color,
                                icon,
                                isCustom: true,
                            }
                        }
                    };
                });
            },

            deleteAttribute: (id, options) => {
                set((state) => {
                    const newAttributes = { ...state.attributes };
                    delete newAttributes[id];

                    // Handle tasks associated with this attribute
                    // For now, if no transfer, we might leave them or delete them?
                    // User story says: "option to reassign existing XP to a core attribute or delete the history".
                    // That implies changing historical completed tasks? 
                    // For now, let's keep it simple: Just remove the attribute. 
                    // Tasks might point to an invalid attribute ID, so we should filter or update them.

                    let newTasks = state.tasks;
                    if (options?.transferTo && state.attributes[options.transferTo]) {
                        newTasks = state.tasks.map(t => {
                            if (t.attribute === id) return { ...t, attribute: options.transferTo! };
                            return t;
                        });
                    } else {
                        // If we are just deleting, we might want to delete the tasks too to clean up?
                        newTasks = state.tasks.filter(t => t.attribute !== id);
                    }

                    return {
                        attributes: newAttributes,
                        tasks: newTasks
                    };
                });
            },

            resetGame: () => {
                set({ ...INITIAL_STATE, tasks: [] });
            },
        }),
        {
            name: 'game-storage',
            storage: createJSONStorage(() => AsyncStorage),
            version: 1,
            migrate: (persistedState: any, version: number) => {
                if (version === 0 || !version) {
                    // Migrate from version 0 to 1
                    const oldState = persistedState as GameState;
                    const newAttributes: any = { ...oldState.attributes };

                    const DEFAULT_COLORS: Record<string, string> = {
                        intelligence: '#2196F3',
                        strength: '#F44336',
                        love: '#E91E63',
                        network: '#9C27B0',
                        family: '#4CAF50',
                    };

                    Object.keys(newAttributes).forEach(key => {
                        const attr = newAttributes[key];
                        if (!attr.id) attr.id = key;
                        if (!attr.color) attr.color = DEFAULT_COLORS[key] || '#FFC107'; // Default to Amber if unknown
                        if (attr.isCustom === undefined) attr.isCustom = !DEFAULT_COLORS[key];
                    });

                    return {
                        ...oldState,
                        attributes: newAttributes
                    };
                }
                return persistedState;
            },
            onRehydrateStorage: () => (state) => {
                state?.checkDailyReset();
            }
        }
    )
);

const scheduleTaskNotification = async (task: Task): Promise<string | undefined> => {
    if (!task.reminderTime) return undefined;

    const date = new Date(task.reminderTime);
    // Explicitly casting or adding type: 'calendar' might be needed depending on version, 
    // but typically just passing the object works if strictly typed. 
    // Let's us specific imports or just 'any' cast if generic type is tricky, 
    // BUT better to use the correct type.

    const now = Date.now();
    const triggerTimestamp = date.getTime();

    if (isNaN(triggerTimestamp)) {
        console.error("Invalid reminder time for task", task.id);
        return undefined;
    }

    // If time is in the past, schedule for 5 seconds from now (or ignore)
    // For now, let's just ensure it's positive.
    let seconds = (triggerTimestamp - now) / 1000;
    if (seconds <= 0) seconds = 1; // Immediate-ish

    // Explicit casting to any to avoid strict type issues with trigger union
    const trigger: any = task.isDaily ? {
        type: Notifications.SchedulableTriggerInputTypes.CALENDAR,
        hour: date.getHours(),
        minute: date.getMinutes(),
        repeats: true,
    } : {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: seconds,
        repeats: false,
    };

    try {
        const id = await Notifications.scheduleNotificationAsync({
            content: {
                title: "Quest Reminder",
                body: `Time to complete: ${task.title}`,
                data: { taskId: task.id },
                categoryIdentifier: 'quest',
            },
            trigger,
        });
        return id;
    } catch (e) {
        console.error("Failed to schedule notification", e);
        return undefined;
    }
}

