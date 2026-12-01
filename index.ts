import 'react-native-reanimated';
import { Buffer } from 'buffer';

// whisper.rn → safe-buffer expects Node's Buffer in native release bundles.
global.Buffer = global.Buffer ?? Buffer;

import { registerRootComponent } from 'expo';

import App from './App';

// registerRootComponent calls AppRegistry.registerComponent('main', () => App);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
registerRootComponent(App);
