import { Drawer } from 'expo-router/drawer';
import { Sidebar } from '../../src/ui/Sidebar';
import { DataProvider } from '../../src/store/DataContext';

export default function AppLayout() {
    return (
        <DataProvider>
            <Drawer
                drawerContent={(props) => <Sidebar {...props} />}
                screenOptions={{
                    headerShown: false,
                    drawerType: 'slide',
                    overlayColor: 'rgba(0,0,0,0.5)',
                    drawerStyle: {
                        width: 280,
                    },
                }}
            >
                <Drawer.Screen name="(tabs)" options={{ drawerLabel: 'Home' }} />
            </Drawer>
        </DataProvider>
    );
}
