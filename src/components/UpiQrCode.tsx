import qrFactory from 'qrcode-generator';
import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Rect } from 'react-native-svg';

interface UpiQrCodeProps {
    value: string;
    size?: number;
}

export function UpiQrCode({ value, size = 210 }: UpiQrCodeProps) {
    const matrix = useMemo(() => {
        const qr = qrFactory(0, 'M');
        qr.addData(value);
        qr.make();
        const count = qr.getModuleCount();
        const modules: { x: number; y: number }[] = [];
        for (let r = 0; r < count; r++) {
            for (let c = 0; c < count; c++) {
                if (qr.isDark(r, c)) {
                    modules.push({ x: c, y: r });
                }
            }
        }
        return { count, modules };
    }, [value]);

    const quietZone = 2;
    const totalUnits = matrix.count + quietZone * 2;

    return (
        <View style={[styles.wrap, { width: size, height: size }]}>
            <Svg width={size} height={size} viewBox={`0 0 ${totalUnits} ${totalUnits}`}>
                <Rect x={0} y={0} width={totalUnits} height={totalUnits} fill="#ffffff" />
                {matrix.modules.map((m) => (
                    <Rect
                        key={`${m.x}-${m.y}`}
                        x={m.x + quietZone}
                        y={m.y + quietZone}
                        width={1.02}
                        height={1.02}
                        fill="#0f172a"
                    />
                ))}
            </Svg>
        </View>
    );
}

const styles = StyleSheet.create({
    wrap: {
        backgroundColor: '#ffffff',
        borderRadius: 14,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: '#e2e8f0',
    },
});
