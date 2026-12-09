# Signing key

`roxswap.pem` is the private key used to pack the `.crx` files.

It is committed on purpose so that every release keeps the **same extension ID**
(`chrome-extension://<id>`), which matters for permissions and for users updating
in place. Anyone can sign a build with it, which is fine for an open-source project.

Pack a new build:

```bash
chrome --pack-extension=/path/to/roxswap --pack-extension-key=keys/roxswap.pem
```
