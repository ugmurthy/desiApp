---
author: desi
date: 26-12-02
title: Fix macOS en0 Routing Issue with /32 Netmask
excerpt: Step-by-step repair for invalid subnet routes caused by /32 netmask on macOS en0 interface.
---

### Repair Steps for macOS Routing Table Issue on en0

**Issue Summary:** The `en0` interface is misconfigured with a `/32` netmask (255.255.255.255), causing invalid (`!`) routes for the subnet (`192.168.1`), own IP (`192.168.1.16/32`), and gateway (`192.168.1.1/32`). This prevents outbound traffic to other subnet hosts like 192.168.1.18 (Raspberry Pi), as the subnet is not treated as on-link. Reconfigure to `/24` netmask (255.255.255.0) to validate routes. Incoming pings from Pi work due to L2 ARP responses.

**Prerequisites:** Run commands in Terminal as admin (use `sudo`). Backup current network config via System Preferences > Network > [Wi-Fi/Ethernet] > Advanced > TCP/IP > Renew DHCP Lease (if DHCP) or note static settings. Test ping after each major step.

#### Step 1: Verify Current Interface Configuration
```
ifconfig en0 | grep -E 'inet|netmask|status'
```
- **Explanation:** Confirms IP (192.168.1.16) and netmask (likely `netmask 0xffffff00` or `/32`). Also check `status: active`. Note `ether` MAC for reference.

#### Step 2: Delete Invalid /32 Routes (Clears Conflicts)
```
sudo route delete 192.168.1.16/32
sudo route delete 192.168.1.1/32
sudo route delete 192.168.1
```
- **Explanation:** Removes rejected `/32` host routes and invalid subnet route (`!` flag). Run `netstat -rn` after to verify removal. Ignore "not in table" errors.

#### Step 3: Reconfigure Interface with Correct /24 Netmask
```
sudo ifconfig en0 inet 192.168.1.16 netmask 255.255.255.0 up
```
- **Explanation:** Sets IP and proper subnet mask, enabling `192.168.1.0/24` as on-link (removes `!`). Interface must be `up`. Run `netstat -rn` to confirm `192.168.1 link#15 U` (no `!`).

#### Step 4: Flush ARP Cache (Resolves Neighbor Discovery)
```
sudo arp -a -d
```
- **Explanation:** Clears stale ARP entries (e.g., for 192.168.1.18). macOS will re-ARP on next ping. Check with `arp -a` afterward.

#### Step 5: Add/Verify Gateway Route (If Needed)
```
sudo route add default 192.168.1.1
```
- **Explanation:** Ensures default gateway. Already present but re-add if missing post-flush. Verify with `netstat -rn`.

#### Step 6: Test Connectivity
```
ping 192.168.1.18
ping 192.168.1.1
netstat -rn | grep 192.168.1
```
- **Explanation:** Ping Pi (should now succeed bidirectionally). Check routes: subnet/gateway no `!`; Pi ARP entry reappears (`UHLWI`). If fails, run `sudo ifconfig en0 down; sudo ifconfig en0 up` to reset.

#### Step 7: Make Permanent (GUI or Config)
- **Via System Preferences:** Network > [en0 interface] > TCP/IP > Configure IPv4: Manual > IP: 192.168.1.16, Subnet: 255.255.255.0, Router: 192.168.1.1 > Apply.
- **Or script:** Add to `/etc/rc.local` or use `networksetup`:
  ```
  sudo networksetup -setmanual "Wi-Fi" 192.168.1.16 255.255.255.0 192.168.1.1
  ```
- **Explanation:** `ifconfig` changes are temporary (reset on reboot/link). GUI persists.

**Expected Post-Fix `netstat -rn` Snippet:**
```
192.168.1          link#15            UCS                   en0      (no !)
default            192.168.1.1        UGScg                 en0
192.168.1.18       b8:27:eb:...       UHLWI                 en0
```

**Troubleshooting if Persists:**
- Firewall: `sudo pfctl -d` (disable temporarily).
- DHCP conflict: Renew lease or set static.
- Reboot: `sudo reboot`.
- Full flush: `sudo route -n flush; sudo route -n add default 192.168.1.1`.

These steps have been compiled into `network-issue.md` for the full guide.
