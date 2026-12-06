# 星夜来信

本项目通过即梦 CLI 的 SeedMusic 1.0 Preview 生成的一首钢琴与音乐盒背景音乐，2026-12-04。

源文件保留在开发目录 output/dreamina/starlight-music，不进入部署包。发布文件 starlight-letter-v1.mp3 为 44.1kHz、立体声、128kbps MP3，约 62 秒；在本机完成音量降低与首尾淡入淡出，服务器不需要即时生成、转码或即梦凭证。

实际大小、SHA-256 和处理记录见 source.json。该文件位于静态 assets 目录，随部署包发布，不能移入被打包规则排除的 uploads 目录。以后替换音频须使用新版本文件名并更新 src/lib/music.ts，以匹配长缓存策略。
