import React, { useState, useEffect } from 'react';
import { Modal, StyleSheet, Text, View, Pressable } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { Ionicons } from '@expo/vector-icons';
import { Button } from '../ui/Button';

type QRScannerProps = {
    visible: boolean;
    onScan: (data: string) => void;
    onClose: () => void;
    continuous?: boolean;
    onToggleContinuous?: () => void;
};

export function QRScanner({ visible, onScan, onClose, continuous, onToggleContinuous }: QRScannerProps) {
    const [permission, requestPermission] = useCameraPermissions();
    const [scanned, setScanned] = useState(false);

    useEffect(() => {
        if (visible && permission && !permission.granted) {
            requestPermission();
        }
        if (visible) {
            setScanned(false);
        }
    }, [visible, permission]);

    if (!visible) return null;

    if (!permission) {
        return <View />;
    }

    if (!permission.granted) {
        return (
            <Modal visible={visible} animationType="slide" transparent>
                <View className="flex-1 bg-black/90 justify-center items-center p-8">
                    <Ionicons name="alert-circle" size={64} color="#94a3b8" />
                    <Text className="text-white text-center text-lg font-bold mt-4 mb-2">Camera Access Required</Text>
                    <Text className="text-slate-400 text-center mb-6">We need permission to access your camera to scan barcodes.</Text>
                    <View className="flex-row gap-4">
                        <Button title="Cancel" variant="outline" onPress={onClose} />
                        <Button title="Grant Permission" onPress={requestPermission} />
                    </View>
                </View>
            </Modal>
        );
    }

    const handleBarcodeScanned = ({ data }: { data: string }) => {
        if (scanned) return;
        setScanned(true);
        onScan(data);
        setTimeout(() => setScanned(false), 2000);
    };

    return (
        <Modal visible={visible} animationType="slide" presentationStyle="fullScreen">
            <View className="flex-1 bg-black">
                {/* Header / Close */}
                <View className="absolute top-10 left-4 right-4 z-50 flex-row justify-between items-center">
                    <Text className="text-white font-bold text-lg">Scan Barcode</Text>
                    <View className="flex-row gap-3 items-center">
                        {onToggleContinuous && (
                            <Pressable
                                onPress={onToggleContinuous}
                                className={`px-3 py-1.5 rounded-full flex-row items-center gap-1.5 ${continuous ? 'bg-emerald-500' : 'bg-white/20'}`}
                            >
                                <Ionicons name={continuous ? "infinite" : "scan-outline"} size={14} color="white" />
                                <Text className="text-white text-[10px] font-bold uppercase tracking-wider">{continuous ? 'Continuous' : 'Single'}</Text>
                            </Pressable>
                        )}
                        <Pressable onPress={onClose} className="bg-black/40 p-2 rounded-full">
                            <Ionicons name="close" size={24} color="white" />
                        </Pressable>
                    </View>
                </View>

                <CameraView
                    style={StyleSheet.absoluteFillObject}
                    facing="back"
                    onBarcodeScanned={scanned ? undefined : handleBarcodeScanned}
                    barcodeScannerSettings={{
                        barcodeTypes: ["qr", "ean13", "ean8", "code128", "code39", "upc_a", "upc_e"],
                    }}
                >
                    {/* Overlay */}
                    <View className="flex-1 justify-center items-center">
                        <View className="w-64 h-64 border-2 border-primary/80 rounded-3xl bg-transparent relative">
                            {/* Corner Markers */}
                            <View className="absolute top-0 left-0 w-8 h-8 border-t-4 border-l-4 border-white -mt-1 -ml-1 rounded-tl-xl" />
                            <View className="absolute top-0 right-0 w-8 h-8 border-t-4 border-r-4 border-white -mt-1 -mr-1 rounded-tr-xl" />
                            <View className="absolute bottom-0 left-0 w-8 h-8 border-b-4 border-l-4 border-white -mb-1 -ml-1 rounded-bl-xl" />
                            <View className="absolute bottom-0 right-0 w-8 h-8 border-b-4 border-r-4 border-white -mb-1 -mr-1 rounded-br-xl" />
                        </View>
                        <Text className="text-white/80 mt-8 font-medium bg-black/50 px-4 py-2 rounded-full overflow-hidden">
                            Align code within frame
                        </Text>
                    </View>
                </CameraView>
            </View>
        </Modal>
    );
}
