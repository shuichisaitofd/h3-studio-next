# RunPod b3 Veda起動待ちの対策（2026-12-13 JST）

切替対象はb3/runpod.jsのIMAGEだけ。既存のh3-b3-ee67814から、ComfyUI v0.47・Vedaノード・予測器・継続生成ノードを事前導入したh3-b3-veda-prebuilt-238bbe6へ変更する。b3/index.htmlのrunpod.jsキャッシュキーも更新する。b2・他のページ・Modal・iPhone IPAは変更しない。

イメージ準備PR：https://github.com/shuichisaitofd/runpod-h3-mobile/pull/8
ビルド：https://github.com/shuichisaitofd/runpod-h3-mobile/actions/runs/49116207743

現在のb3との差分はLoRAカタログ3件。今回のイメージにも保持し、h3-b3 ee67814とカタログが一致することを確認。生成モデルのダウンロード容量は変えない。既存タグを上書きせず、既存Podやそのデータも変更しない。

検証前のドラフト。ビルド成功と実GPUでの起動・動画生成を確認してから公開する。新規GPUは料金提示・了承後に1台だけ。元のPodは停止・削除しない。テスト用Podの利用終了後はそのPodだけ停止する。

比較はコンテナ入口→ComfyUI応答、Veda準備完了、最初の動画完了を別々に記録する。今回の既存Podは起動時pipインストール中だった。新イメージでgit/pip/予測器ダウンロードが起動時に不要なことをログで確認する。モデルキャッシュやディスク条件が違う場合、総時間の倍率は主張しない。

構文検査および既存b3テスト17件成功。現時点では本番の起動先はまだ変更していない。

ビルド49116207743は成功。新イメージの公開とlinux/amd64対応をレジストリで確認。index digest: sha256:e11fdb33f16b7a8af3e1bc010c4286f1c88361a80c904babf6c1b8a3493b130f。

ユーザーは追加GPUを起動せず次回利用の準備までを指定。新規課金リソースは作成していない。実GPUの準備時間・生成は未検証、本PRは未マージで本番起動先は旧イメージのまま。
