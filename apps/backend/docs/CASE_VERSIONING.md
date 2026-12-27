# Case versioning

Creation writes an immutable revision-zero snapshot within the case transaction. `currentRevision` represents business revisions. The newly added `metadataVersion` is reserved for separate metadata concurrency, but metadata updates and atomic version checks are not implemented yet. History and comparison read existing snapshots; comparisons use saved evaluations rather than calculating rules. The F1 training seed uses `activeSites` as its fact key.
