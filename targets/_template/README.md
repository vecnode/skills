# Adding a target

1. Copy this folder to `targets/<id>/`.
2. Set `id` to `<id>`; the sync check requires the folder and id to match.
3. Record the assistant's verified discovery locations.
4. For a skills-only target, list audited skill names in `enabledSkills`.
5. For a native plugin, use `skillDelivery: "plugin"`, add `plugin` and
   `marketplace` descriptors, and add a manifest builder plus verification
   branch in the scripts.
6. Keep installer scripts out of this repository until that work is agreed.
