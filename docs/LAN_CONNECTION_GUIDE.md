# LAN Connection Guide: Desktop to Mobile

This guide provides step-by-step instructions on how to connect your PantherPOS mobile app to your Desktop POS system over your local Wi-Fi network.

## 1. Prerequisites
*   **Same Wi-Fi Network**: Both your Desktop PC and your Mobile phone **must** be connected to the same Wi-Fi router.
*   **Desktop App Running**: The PantherPOS desktop application must be open and active.
*   **Windows Firewall**: Ensure PantherPOS is allowed to communicate on Private networks (you may see a Windows prompt; click "Allow Access").

## 2. Desktop Setup (The Host)
1.  Open **PantherPOS** on your PC.
2.  Navigate to **Settings** from the left sidebar.
3.  Click on the **Mobile Connect** tab.
4.  You will see a section titled **Desktop Hub Connection** featuring a **QR Code**.
    *   *Note: The app automatically detects your PC's IP address and encodes it into this QR code.*

## 3. Mobile Setup (The Client)
1.  Open the **PantherPOS** mobile app on your Android or iOS device.
2.  Go to **Settings** -> **Mobile Connect**.
3.  Tap the purple **Scan QR Code** button.
4.  Point your phone's camera at the QR code displayed on your Desktop screen.
5.  All connection details (IP, Port, and Key) will be automatically filled.
6.  Tap **Test Connection**. You should see a green success message: *"Connected to [PC-Name]"*.

## 4. First-Time Synchronization
1.  Once connected, tap the **Sync Now** button on your mobile app.
2.  This will download all your Products, Bills, and Settings from the PC to your phone.
3.  **Sync Complete**: You can now start taking orders on your mobile device!

## 5. Troubleshooting
*   **"Connection Failed" / "Timed Out"**: 
    1.  **Windows Firewall (Most Common Cause)**:
        *   Open **Control Panel** -> **System and Security** -> **Windows Defender Firewall**.
        *   Click **Advanced settings**.
        *   **Inbound Rules** -> **New Rule**.
        *   Select **Port** -> **Next** -> **TCP** -> Specific local ports: **3000**.
        *   **Allow the connection** -> **Next**.
        *   Check **Domain**, **Private**, and **Public** -> **Next**.
        *   Name: `PantherPOS Mobile Sync` -> **Finish**.
    2.  **Network Profile**: Ensure your PC's network profile is set to **Private** (Settings -> Network & Internet -> Status -> Properties).
    3.  **Antivirus**: Temporarily disable third-party antivirus firewalls to test.
*   **"Invalid QR Code"**: Ensure you are scanning the QR code from the **Mobile Connect** tab and not a payment QR.
*   **Slow Sync**: Large databases may take a few seconds to transfer. Ensure you have a stable Wi-Fi signal.

## 6. How it Works (Technical Overview)

For developers interested in the underlying mechanics of this connection:

### The Discovery Mechanism
The Desktop application uses a built-in discovery service that probes the PC's network interfaces (`os.networkInterfaces`). It prioritizes local IPv4 addresses (typically starting with `192.168.x.x` or `10.x.x.x`).

### The QR Payload
The QR code on the desktop is not just a link; it's a serialized JSON object containing:
*   `ip`: The PC's local network address.
*   `port`: The port on which the POS server is listening (default: `3000`).
*   `key`: A unique API key for secure communication.

### The Mobile Client
When you scan the QR code with the mobile app:
1.  **Parsing**: The app parses the JSON and updates the internal synchronization service.
2.  **Handshake**: The mobile app sends a "Test Connection" heartbeat to `http://[PC_IP]:3000/api/heartbeat`.
3.  **Data Exchange**: During synchronization, the mobile app requests a data export from the desktop. The desktop fetches the latest data from its SQLite database, packages it as JSON, and sends it over the local network to the mobile app, which then populates its local IndexedDB.

---
*For remote synchronization via the internet, please refer to the Cloud Sync section in the main manual.*
