import React, { useState } from 'react';
import { Modal, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Colors } from '../constants/Colors';
import { useGameStore } from '../stores/gameStore';

interface AttributeCreatorProps {
    visible: boolean;
    onClose: () => void;
}

const AVAILABLE_COLORS = [
    '#2196F3', // Blue
    '#F44336', // Red
    '#E91E63', // Pink
    '#9C27B0', // Purple
    '#4CAF50', // Green
    '#FFC107', // Amber
    '#FF5722', // Deep Orange
    '#795548', // Brown
    '#607D8B', // Blue Grey
    '#00BCD4', // Cyan
];

export default function AttributeCreator({ visible, onClose }: AttributeCreatorProps) {
    const { addAttribute } = useGameStore();
    const [name, setName] = useState('');
    const [selectedColor, setSelectedColor] = useState(AVAILABLE_COLORS[0]);

    const handleCreate = () => {
        if (!name.trim()) return;
        addAttribute(name, selectedColor);
        setName('');
        onClose();
    };

    return (
        <Modal visible={visible} animationType="slide" transparent>
            <View style={styles.modalOverlay}>
                <View style={styles.modalContent}>
                    <Text style={styles.modalTitle}>New Attribute</Text>

                    <Text style={styles.label}>Name</Text>
                    <TextInput
                        style={styles.input}
                        placeholder="e.g. Creativity"
                        placeholderTextColor={Colors.textDim}
                        value={name}
                        onChangeText={setName}
                    />

                    <Text style={styles.label}>Color</Text>
                    <View style={styles.colorGrid}>
                        {AVAILABLE_COLORS.map(color => (
                            <TouchableOpacity
                                key={color}
                                style={[
                                    styles.colorCircle,
                                    { backgroundColor: color },
                                    selectedColor === color && styles.selectedColor
                                ]}
                                onPress={() => setSelectedColor(color)}
                            />
                        ))}
                    </View>

                    <View style={styles.actions}>
                        <TouchableOpacity onPress={onClose} style={styles.cancelButton}>
                            <Text style={styles.cancelText}>Cancel</Text>
                        </TouchableOpacity>
                        <TouchableOpacity onPress={handleCreate} style={styles.createButton}>
                            <Text style={styles.createText}>Create</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </View>
        </Modal>
    );
}

const styles = StyleSheet.create({
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.8)',
        justifyContent: 'center',
        padding: 16,
    },
    modalContent: {
        backgroundColor: Colors.surface,
        borderRadius: 16,
        padding: 24,
    },
    modalTitle: {
        fontSize: 24,
        fontWeight: 'bold',
        color: Colors.text,
        marginBottom: 24,
        textAlign: 'center',
    },
    label: {
        color: Colors.textDim,
        fontSize: 12,
        marginBottom: 8,
        textTransform: 'uppercase',
    },
    input: {
        backgroundColor: Colors.background,
        color: Colors.text,
        padding: 12,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: Colors.border,
        marginBottom: 24,
    },
    colorGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 12,
        marginBottom: 32,
    },
    colorCircle: {
        width: 32,
        height: 32,
        borderRadius: 16,
    },
    selectedColor: {
        borderWidth: 3,
        borderColor: Colors.text,
    },
    actions: {
        flexDirection: 'row',
        justifyContent: 'space-between',
    },
    cancelButton: {
        padding: 12,
    },
    cancelText: {
        color: Colors.textDim,
        fontWeight: '600',
    },
    createButton: {
        backgroundColor: Colors.primary,
        paddingHorizontal: 24,
        paddingVertical: 12,
        borderRadius: 8,
    },
    createText: {
        color: 'black',
        fontWeight: 'bold',
    },
});
