# Upstream integration policy

The upstream catalogue is a research shortlist, not an installed dependency list.

For every integration record:
- canonical repository URL and commit/tag;
- source-code license and exact license file;
- model/weight license, dataset license, asset license and API terms separately;
- supported engine versions, operating systems and CPU architectures;
- build prerequisites and native binary availability;
- integration adapter owner and tests;
- update date and known limitations.

Do not infer legal permission from GitHub's SPDX badge alone. Do not bundle upstream source, model weights, datasets or generated assets until their exact terms are reviewed. A source repository's license does not automatically cover downloaded models or assets.
