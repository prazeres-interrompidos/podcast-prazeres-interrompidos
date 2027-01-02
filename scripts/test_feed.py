import io
import unittest
from unittest.mock import patch
import gerar

OLD=b'<rss><channel><item><guid>old</guid><pubDate>Sun, 27 Dec 2026 06:00:00 GMT</pubDate><enclosure url="https://example.org/old.mp3"/></item></channel></rss>'
NEW=OLD.replace(b'<channel>',b'<channel><item><guid>new</guid><pubDate>Sat, 02 Jan 2027 06:00:00 GMT</pubDate><enclosure url="https://example.org/new.mp3"/></item>')
class Feed(unittest.TestCase):
 def test_freshness(self):
  for payloads in ([NEW,OLD],[OLD,NEW]):
   with patch.object(gerar.urllib.request,'urlopen',side_effect=[io.BytesIO(p) for p in payloads]):
    self.assertEqual(gerar.fetch_feed(),NEW)
 def test_one_unavailable(self):
  for payloads in ([OSError('offline'),io.BytesIO(NEW)],[io.BytesIO(NEW),OSError('offline')]):
   with patch.object(gerar.urllib.request,'urlopen',side_effect=payloads):
    self.assertEqual(gerar.fetch_feed(),NEW)
 def test_canonical_tie(self):
  other=NEW.replace(b'<guid>new</guid>',b'<guid>alternate</guid>')
  with patch.object(gerar.urllib.request,'urlopen',side_effect=[io.BytesIO(NEW),io.BytesIO(other)]):
   self.assertEqual(gerar.fetch_feed(),NEW)
if __name__=='__main__': unittest.main()
