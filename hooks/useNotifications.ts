import type * as NotificationsType from 'expo-notifications';
import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { useGameStore } from '../stores/gameStore';

export function useNotifications() {
    const { completeTask } = useGameStore();
    const router = useRouter();

    useEffect(() => {
        let Notifications: typeof NotificationsType;
        try {
            Notifications = require('expo-notifications');
        } catch (e) {
            console.warn("Notifications module not available");
            return;
        }

        registerForPushNotificationsAsync();

        // Handle notification received while app is foregrounded
        Notifications.setNotificationHandler({
            handleNotification: async () => ({
                shouldShowAlert: true,
                shouldPlaySound: true,
                shouldSetBadge: false,
                shouldShowBanner: true,
                shouldShowList: true,
            }),
        });

        // Set up categories (actions)
        Notifications.setNotificationCategoryAsync('quest', [
            {
                identifier: 'COMPLETE',
                buttonTitle: 'Complete',
                options: {
                    opensAppToForeground: true,
                },
            },
            {
                identifier: 'DISMISS',
                buttonTitle: 'Dismiss',
                options: {
                    isDestructive: true,
                },
            },
        ]);

        // Handle user interaction with notification
        const subscription = Notifications.addNotificationResponseReceivedListener(response => {
            const actionIdentifier = response.actionIdentifier;
            const taskId = response.notification.request.content.data.taskId;

            if (actionIdentifier === 'COMPLETE' && taskId) {
                // Complete the quest
                const { levelUp } = completeTask(taskId as string);
                if (levelUp) {
                    // Navigate to quests screen or show modal if possible? 
                    // For now, just completing logic is fine.
                }
            }
        });

        return () => subscription.remove();
    }, []);
}

async function registerForPushNotificationsAsync() {
    let Notifications: typeof NotificationsType;
    try {
        Notifications = require('expo-notifications');
    } catch (e) {
        return;
    }
    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;

    if (existingStatus !== 'granted') {
        const { status } = await Notifications.requestPermissionsAsync();
        finalStatus = status;
    }

    if (finalStatus !== 'granted') {
        console.log('Failed to get push token for push notification!');
        return;
    }
}
