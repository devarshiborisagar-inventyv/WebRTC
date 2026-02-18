## Testing Setup

Run the Angular dev server with SSL enabled and accessible over the LAN:

```bash
ng serve --host 0.0.0.0 --ssl true
```

You will see output similar to:

```
NOTE: Raw file sizes do not reflect development server per-request transformations.
➜  Local:   https://localhost:4200/
➜  Network: https://10.32.194.225:4200/
➜  Network: https://172.19.32.1:4200/
➜  press h + enter to show help
```

Use the **Network URL** to access the application from other devices on the same LAN.

---

## Signaling Method (Temporary)

Since a signaling server is not yet implemented, SDP exchange is performed manually using textboxes.

### Steps

1. **Generate Offer (User 1)**
   - Copy the **Offer Object** printed in the terminal.

2. **Handle Offer (User 2)**
   - Paste the offer into the textbox.
   - Click **Handle Offer**.

3. **Generate Answer (User 2)**
   - Copy the **Answer SDP** from the terminal.

4. **Handle Answer (User 1)**
   - Paste the answer into the textbox.

5. **ICE Candidate Exchange**
   - Copy ICE candidates from one user’s terminal.
   - Paste into the other user’s textbox.

---

## Result

Once Offer, Answer, and ICE candidates are exchanged:

**Boom — connection established.**
