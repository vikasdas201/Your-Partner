import { useRef, useState } from 'react';
import { type GestureResponderEvent, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { LightPalette } from '../constants/enterpriseTheme';

interface SignaturePadProps {
    value: string;
    onChange: (svgPath: string) => void;
    height?: number;
}

export function SignaturePad({ value, onChange, height = 160 }: SignaturePadProps) {
    const [currentPath, setCurrentPath] = useState('');
    const currentPathRef = useRef('');
    const pathsRef = useRef<string[]>(value ? [value] : []);

    const handleStart = (evt: GestureResponderEvent) => {
        const { locationX, locationY } = evt.nativeEvent;
        const start = `M ${locationX.toFixed(1)} ${locationY.toFixed(1)}`;
        currentPathRef.current = start;
        setCurrentPath(start);
    };

    const handleMove = (evt: GestureResponderEvent) => {
        const { locationX, locationY } = evt.nativeEvent;
        const next = `${currentPathRef.current} L ${locationX.toFixed(1)} ${locationY.toFixed(1)}`;
        currentPathRef.current = next;
        setCurrentPath(next);
    };

    const handleEnd = () => {
        if (currentPathRef.current) {
            pathsRef.current = [...pathsRef.current, currentPathRef.current];
            onChange(pathsRef.current.join(' '));
        }
        currentPathRef.current = '';
        setCurrentPath('');
    };

    const handleClear = () => {
        pathsRef.current = [];
        currentPathRef.current = '';
        setCurrentPath('');
        onChange('');
    };

    const fullPath = [value, currentPath].filter(Boolean).join(' ');

    return (
        <View style={styles.container}>
            <View style={styles.header}>
                <Text style={styles.label}>Receiver Signature</Text>
                {fullPath ? (
                    <Pressable onPress={handleClear}>
                        <Text style={styles.clearText}>Clear</Text>
                    </Pressable>
                ) : null}
            </View>
            <View
                style={[styles.pad, { height }]}
                onStartShouldSetResponder={() => true}
                onMoveShouldSetResponder={() => true}
                onResponderGrant={handleStart}
                onResponderMove={handleMove}
                onResponderRelease={handleEnd}
            >
                <Svg style={StyleSheet.absoluteFill} pointerEvents="none">
                    {fullPath ? (
                        <Path
                            d={fullPath}
                            stroke="#0f172a"
                            strokeWidth={2.6}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            fill="none"
                        />
                    ) : null}
                </Svg>
                {!fullPath ? <Text style={styles.placeholder}>Sign inside this box</Text> : null}
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { gap: 6 },
    header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    label: { fontSize: 12, fontWeight: '700', color: LightPalette.textMuted },
    clearText: { fontSize: 12, fontWeight: '700', color: '#dc2626' },
    pad: {
        backgroundColor: '#f8fafc',
        borderWidth: 1.5,
        borderStyle: 'dashed',
        borderColor: '#cbd5e1',
        borderRadius: 12,
        justifyContent: 'center',
        alignItems: 'center',
        overflow: 'hidden',
    },
    placeholder: { color: '#94a3b8', fontSize: 13, fontWeight: '500' },
});
