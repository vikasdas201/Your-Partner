import { useMemo, useState } from 'react';
import {
    FlatList,
    Modal,
    Pressable,
    StyleSheet,
    Text,
    TextInput,
    View,
} from 'react-native';
import { DarkPalette } from '../constants/enterpriseTheme';
import type { StaffMember } from '../lib/adminApi';

interface StaffPickerModalProps {
    visible: boolean;
    title: string;
    staff: StaffMember[];
    selectedId: string | null;
    onSelect: (staffId: string | null) => void;
    onClose: () => void;
}

export function StaffPickerModal({
    visible,
    title,
    staff,
    selectedId,
    onSelect,
    onClose,
}: StaffPickerModalProps) {
    const [search, setSearch] = useState('');

    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase();
        if (!q) return staff;
        return staff.filter(
            (s) =>
                s.full_name.toLowerCase().includes(q) ||
                s.role.toLowerCase().includes(q) ||
                (s.email ?? '').toLowerCase().includes(q)
        );
    }, [staff, search]);

    return (
        <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
            <View style={styles.backdrop}>
                <View style={styles.sheet}>
                    <View style={styles.header}>
                        <Text style={styles.title}>{title}</Text>
                        <Pressable onPress={onClose}>
                            <Text style={styles.closeText}>Close</Text>
                        </Pressable>
                    </View>
                    <TextInput
                        style={styles.search}
                        value={search}
                        onChangeText={setSearch}
                        placeholder="Search name, role, or email..."
                        placeholderTextColor={DarkPalette.textMuted}
                    />
                    <Pressable
                        style={[styles.row, selectedId === null && styles.rowActive]}
                        onPress={() => {
                            onSelect(null);
                            onClose();
                        }}
                    >
                        <Text style={styles.name}>Unassigned</Text>
                        {selectedId === null ? <Text style={styles.check}>✓</Text> : null}
                    </Pressable>
                    <FlatList
                        data={filtered}
                        keyExtractor={(item) => item.id}
                        style={styles.list}
                        renderItem={({ item }) => {
                            const active = item.id === selectedId;
                            return (
                                <Pressable
                                    style={[styles.row, active && styles.rowActive]}
                                    onPress={() => {
                                        onSelect(item.id);
                                        onClose();
                                    }}
                                >
                                    <View style={{ flex: 1 }}>
                                        <Text style={styles.name}>{item.full_name}</Text>
                                        <Text style={styles.sub}>
                                            {item.role.replace('_', ' ')}
                                            {!item.is_active ? ' · Disabled' : ''}
                                        </Text>
                                    </View>
                                    {active ? <Text style={styles.check}>✓</Text> : null}
                                </Pressable>
                            );
                        }}
                    />
                </View>
            </View>
        </Modal>
    );
}

const styles = StyleSheet.create({
    backdrop: {
        flex: 1,
        backgroundColor: 'rgba(2,6,23,0.72)',
        justifyContent: 'flex-end',
    },
    sheet: {
        backgroundColor: DarkPalette.surface,
        borderTopLeftRadius: 22,
        borderTopRightRadius: 22,
        padding: 20,
        maxHeight: '72%',
        borderTopWidth: 1,
        borderColor: DarkPalette.border,
        gap: 12,
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    title: {
        color: DarkPalette.text,
        fontSize: 17,
        fontWeight: '700',
    },
    closeText: {
        color: DarkPalette.textMuted,
        fontSize: 14,
        fontWeight: '600',
    },
    search: {
        backgroundColor: DarkPalette.surfaceMuted,
        borderWidth: 1,
        borderColor: DarkPalette.border,
        borderRadius: 12,
        paddingHorizontal: 14,
        paddingVertical: 10,
        color: DarkPalette.text,
        fontSize: 14,
    },
    list: {
        maxHeight: 340,
    },
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingVertical: 12,
        paddingHorizontal: 12,
        borderRadius: 12,
        borderBottomWidth: 1,
        borderBottomColor: 'rgba(148,163,184,0.1)',
    },
    rowActive: {
        backgroundColor: DarkPalette.primarySoft,
    },
    name: {
        color: DarkPalette.text,
        fontSize: 14,
        fontWeight: '700',
    },
    sub: {
        color: DarkPalette.textMuted,
        fontSize: 12,
        marginTop: 2,
        textTransform: 'capitalize',
    },
    check: {
        color: DarkPalette.primary,
        fontWeight: '800',
        fontSize: 16,
    },
});
