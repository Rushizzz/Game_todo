import { Plus } from 'lucide-react-native';
import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import AttributeCreator from '../../components/AttributeCreator';
import { Colors } from '../../constants/Colors';
import { useGameStore } from '../../stores/gameStore';
import { getProgressToNextLevel } from '../../utils/leveling';

export default function AttributesScreen() {
    const { attributes, deleteAttribute } = useGameStore();
    const [creatorVisible, setCreatorVisible] = useState(false);

    const attributeList = Object.values(attributes);

    return (
        <View style={styles.container}>
            <ScrollView contentContainerStyle={styles.scrollContent}>
                <View style={styles.headerRow}>
                    <Text style={styles.screenTitle}>Attributes</Text>
                    <TouchableOpacity onPress={() => setCreatorVisible(true)} style={styles.addButton}>
                        <Plus color="black" size={24} />
                    </TouchableOpacity>
                </View>

                {attributeList.length === 0 ? (
                    <View style={{ padding: 20, alignItems: 'center' }}>
                        <Text style={{ color: Colors.text, marginBottom: 10 }}>No attributes found.</Text>
                        <TouchableOpacity
                            onPress={() => useGameStore.getState().resetGame()}
                            style={{ backgroundColor: Colors.danger, padding: 10, borderRadius: 8 }}
                        >
                            <Text style={{ color: 'white', fontWeight: 'bold' }}>Reset Defaults</Text>
                        </TouchableOpacity>
                    </View>
                ) : (
                    attributeList.map((attr) => {
                        const { percentage, needed, current } = getProgressToNextLevel(attr.totalXp, attr.level);

                        return (
                            <View key={attr.id} style={[styles.card, { borderLeftColor: attr.color }]}>
                                <View style={styles.header}>
                                    <Text style={styles.name}>{attr.name.toUpperCase()}</Text>
                                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                                        <Text style={[styles.level, { color: Colors.primary }]}>Lvl {attr.level}</Text>
                                        <TouchableOpacity onPress={() => deleteAttribute(attr.id)}>
                                            <Text style={{ color: Colors.danger, fontSize: 12 }}>DELETE</Text>
                                        </TouchableOpacity>
                                    </View>
                                </View>

                                {/* XP Bar */}
                                <View style={styles.barBackground}>
                                    <View style={[styles.barFill, { width: `${percentage * 100}%`, backgroundColor: attr.color }]} />
                                </View>

                                <View style={styles.footer}>
                                    <Text style={styles.xpText}>{current} / {needed} XP to next level</Text>
                                    <Text style={styles.totalXp}>Total: {attr.totalXp}</Text>
                                </View>
                            </View>
                        );
                    })
                )}
            </ScrollView>

            <AttributeCreator visible={creatorVisible} onClose={() => setCreatorVisible(false)} />
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: Colors.background,
    },
    scrollContent: {
        padding: 16,
    },
    headerRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 16,
    },
    screenTitle: {
        fontSize: 24,
        fontWeight: 'bold',
        color: Colors.text,
    },
    addButton: {
        backgroundColor: Colors.primary,
        padding: 8,
        borderRadius: 50,
    },
    card: {
        backgroundColor: Colors.surface,
        borderRadius: 12,
        padding: 16,
        marginBottom: 16,
        borderLeftWidth: 4,
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginBottom: 12,
    },
    name: {
        color: Colors.text,
        fontSize: 18,
        fontWeight: 'bold',
    },
    level: {
        color: Colors.primary,
        fontSize: 18,
        fontWeight: 'bold',
    },
    barBackground: {
        height: 8,
        backgroundColor: Colors.surfaceHighlight,
        borderRadius: 4,
        overflow: 'hidden',
        marginBottom: 8,
    },
    barFill: {
        height: '100%',
    },
    footer: {
        flexDirection: 'row',
        justifyContent: 'space-between',
    },
    xpText: {
        color: Colors.textDim,
        fontSize: 12,
    },
    totalXp: {
        color: Colors.textDim,
        fontSize: 12,
    }
});
