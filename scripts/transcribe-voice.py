import io
import json
import sys
from pathlib import Path

import av
import numpy as np
from faster_whisper import WhisperModel


def decode(audio):
    max_samples = 32 * 16000
    resampler = av.AudioResampler(format="fltp", layout="mono", rate=16000)
    chunks = []
    samples = 0
    with av.open(io.BytesIO(audio)) as container:
        for frame in container.decode(audio=0):
            for output in resampler.resample(frame):
                chunks.append(output.to_ndarray().ravel())
                samples += output.samples
            if samples >= max_samples:
                break
    if not chunks:
        raise ValueError("No audio samples")
    return np.concatenate(chunks)[:max_samples]


def main():
    audio = sys.stdin.buffer.read(2 * 1024 * 1024 + 1)
    if not audio or len(audio) > 2 * 1024 * 1024:
        raise ValueError("Invalid audio size")
    bundled = Path(sys.prefix) / "whisper-small"
    source = str(bundled) if (bundled / "model.bin").is_file() else "small"
    model = WhisperModel(source, device="cpu", compute_type="int8", local_files_only=True)
    segments, _ = model.transcribe(
        decode(audio), task="transcribe", multilingual=True,
        vad_filter=True, condition_on_previous_text=False,
    )
    transcript = ", ".join(segment.text.strip().rstrip(".,") for segment in segments if segment.text.strip())
    print(json.dumps({"transcript": transcript}))


if __name__ == "__main__":
    main()
