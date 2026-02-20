import { Redirect } from 'expo-router';

export default function Index() {
    // TODO: Check if user is authenticated
    // For now, redirect to connect screen
    return <Redirect href="/(auth)/connect" />;
}
