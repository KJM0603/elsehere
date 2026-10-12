# make_audio.py가 만든 audio_parts/jobs.json(file, voice, text)을 Windows TTS로 16kHz mono wav로 합성한다.
# 이 파일에는 한글 리터럴을 두지 않는다(PowerShell 5.1이 BOM 없는 UTF-8 스크립트를 ANSI로 읽음).
Add-Type -AssemblyName System.Speech
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$dir = Join-Path $here "audio_parts"
$jobs = Get-Content (Join-Path $dir "jobs.json") -Raw -Encoding UTF8 | ConvertFrom-Json
$fmt = New-Object System.Speech.AudioFormat.SpeechAudioFormatInfo(16000, [System.Speech.AudioFormat.AudioBitsPerSample]::Sixteen, [System.Speech.AudioFormat.AudioChannel]::Mono)
$synth = New-Object System.Speech.Synthesis.SpeechSynthesizer
foreach ($j in $jobs) {
    $synth.SelectVoice($j.voice)
    $synth.SetOutputToWaveFile((Join-Path $dir $j.file), $fmt)
    $synth.Speak($j.text)
    $synth.SetOutputToNull()
}
$synth.Dispose()
"{0} parts" -f @($jobs).Count
