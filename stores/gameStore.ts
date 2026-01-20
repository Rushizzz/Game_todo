import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { Difficulty, GameState, Task } from '../types/game';
import { calculateLevelFromXp } from '../utils/leveling';

interface GameActions {
    addTask: (task: Omit<Task, 'id' | 'createdAt' | 'completed'>) => void;
    updateTask: (taskId: string, updates: Partial<Task>) => void;
    completeTask: (taskId: string) => { levelUp: boolean };
    uncompleteTask: (taskId: string) => void; // New Action
    deleteTask: (taskId: string) => void;
    damagePlayer: (amount: number) => void;
    healPlayer: (amount: number) => void;
    checkDailyReset: () => void;
    resetGame: () => void;
    setUserName: (name: string) => void;
}

const INITIAL_STATE: Omit<GameState, 'tasks'> = {
    attributes: {
        intelligence: { name: 'intelligence', level: 1, xp: 0, totalXp: 0 },
        strength: { name: 'strength', level: 1, xp: 0, totalXp: 0 },
        love: { name: 'love', level: 1, xp: 0, totalXp: 0 },
        network: { name: 'network', level: 1, xp: 0, totalXp: 0 },
        family: { name: 'family', level: 1, xp: 0, totalXp: 0 },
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
                    const Notifications = require('expo-notifications');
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
                    const Notifications = require('expo-notifications');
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
                    const Notifications = require('expo-notifications');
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

            resetGame: () => {
                set({ ...INITIAL_STATE, tasks: [] });
            },
        }),
        {
            name: 'game-storage',
            storage: createJSONStorage(() => AsyncStorage),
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

    const Notifications = require('expo-notifications');

    // For repeating daily at specific time, we use:
    const trigger = {
        type: Notifications.SchedulableTriggerInputTypes.CALENDAR,
        hour: date.getHours(),
        minute: date.getMinutes(),
        repeats: false,
    } as any;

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

