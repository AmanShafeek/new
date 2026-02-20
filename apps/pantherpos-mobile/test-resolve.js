try {
    console.log('Attempting to resolve react-native-worklets/plugin...');
    const plugin = require('react-native-worklets/plugin');
    console.log('Success: react-native-worklets/plugin resolved.');
} catch (e) {
    console.error('Error: Failed to resolve react-native-worklets/plugin');
    console.error(e);
}

try {
    console.log('Attempting to resolve react-native-reanimated/plugin...');
    const reanimatedPlugin = require('react-native-reanimated/plugin');
    console.log('Success: react-native-reanimated/plugin resolved.');
} catch (e) {
    console.error('Error: Failed to resolve react-native-reanimated/plugin');
    console.error(e);
}
