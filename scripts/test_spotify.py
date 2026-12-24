import io
import json
import time
import unittest
from threading import Event
from unittest.mock import patch
from urllib.error import HTTPError

import spotify


class SpotifyIndex(unittest.TestCase):
    def test_redirects(self):
        slug = 'octavio-nuno/episodes/Apresentao-e1kvbbk'
        links = ['https://podcasters.spotify.com/pod/show/' + slug,
                 'https://creators.spotify.com/pod/show/' + slug,
                 'https://creators.spotify.com/pod/profile/' + slug,
                 'https://open.spotify.com/episode/3qTIwx22tBaYaNeZKgHpLu']
        with patch.object(spotify, 'build_opener') as build:
            op = build.return_value.open
            op.side_effect = [HTTPError(a, 302, '', {'Location':b}, io.BytesIO())
                              for a,b in zip(links, links[1:])]
            self.assertEqual(spotify.resolve(links[0], Event(), time.monotonic()+10),
                             ('3qTIwx22tBaYaNeZKgHpLu','ok'))
            self.assertEqual(op.call_count, 3)

    def test_other_urls(self):
        for link in ['http://open.spotify.com/episode/'+'a'*22, 'https://open.spotify.com/episode/bad',
                     'https://open.spotify.com/show/'+'a'*22, 'https://example.net/episode/'+'a'*22]:
            self.assertIsNone(spotify.spotify_id(link))
            self.assertFalse(spotify.allowed(link))

    def test_use_previous_index(self):
        payload=json.dumps({'a':'1'*22,'b':'2'*22}).encode()
        with (patch.object(spotify, 'urlopen', return_value=io.BytesIO(payload)),
                patch.object(spotify,'resolve') as lookup):
            self.assertEqual(spotify.index_spotify({'a':'https://example.org/'}),{'a':'1'*22})
            lookup.assert_not_called()


if __name__ == '__main__':
    unittest.main()
