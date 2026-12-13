# RunPod b3の次回起動設定（2026-12-13 JST）

ユーザーは旧Podをターミネイト後、毎回の手動設定を不要にするため、CPU並列数12をイメージへ保存し、ワンタップ起動先を対策版へ反映するよう指示した。GPUは起動せず、ビルド・公開と起動設定の確認までを行う。

新しい起動先：ghcr.io/shuichisaitofd/runpod-h3-mobile:h3-b3-veda-prebuilt-2602b8f6537a883029067b0f6f8f053908d4b8cd

ComfyUI v0.47・Vedaノード・予測器・継続生成ノードを事前導入済み。現行b3の追加LoRA3件も保持する。CPU設定はentrypointのOMP/MKL/OpenBLAS/NumExpr各12と、通常のComfyUI起動後に読み込まれるH3CPUThreadsノードのTorch intra-op/inter-op設定で適用する。旧runpyラッパーやTorch先行importは使わない。

b3/runpod.jsのIMAGEとb3/index.htmlのキャッシュキーを変更する。b2・他のページ・Modal・iPhone IPAは変更しない。既存タグを上書きせず、Pod・モデル・動画・ユーザーデータも削除しない。新しいPodにも自動適用される。iPhoneでは画面を一度再読み込みして最新の起動設定を取得する。

イメージ準備PR：https://github.com/shuichisaitofd/runpod-h3-mobile/pull/8
CPU設定込みビルド：https://github.com/shuichisaitofd/runpod-h3-mobile/actions/runs/49123235347
起動先変更PR：https://github.com/shuichisaitofd/h3-studio-next/pull/3

検証：起動設定の構文検査と既存b3テスト17件成功。イメージ側はCPU用テスト3件と実Torchによるビルド時の設定検査を実施する。実GPUによる起動時間・動画生成の速度は未測定で、次回利用時に確認する。事前導入は起動後のgit/pip/予測器DLを省くが、イメージの初回取得、生成用モデルやLoRAの初回ダウンロード、モデル読み込みは残る。

## 公開確認

ビルド49123235347成功。実Torchでintraop_threads=12、interop_threads=12を確認し、pip整合性検査も成功。レジストリの環境変数OMP/MKL/OpenBLAS/NumExpr各12、entrypoint、linux/amd64を確認。

index digest: sha256:99d9b60f3cf61ce41b88794b3ad81c0963471dfa10f9291d5e966dfd3fc3c1a9
amd64 digest: sha256:ae58dcc239570b401d780e95050385f1eac6379205a800d5b4cb6783dc097510

ユーザー指示に従い、この起動先変更をmainへ反映する。GPUは起動していない。生成速度の改善幅は未測定。
