import { useRef, useState, type ReactNode } from 'react';
import { Box, Button, Flex, Grid, Heading, Icon, IconButton, Spinner, Text } from '@chakra-ui/react';
import { Maximize, Monitor, Volume2, VolumeX } from 'lucide-react';
import InviteLink from '@/components/InviteLink';
import { StreamVideo, StreamAudio } from '@/components/MediaStreamElement';

interface CameraFeed { stream: MediaStream; visible: boolean; }

interface ScreenStageProps {
  roomCode: string;
  partnerOnline: boolean;
  partnerSharing: boolean;
  partnerScreen: MediaStream | null;
  partnerScreenAudio: MediaStream | null;
  localScreen: MediaStream | null;
  localCameraStream: MediaStream | null;
  cameraOn: boolean;
  cameraFeeds: CameraFeed[];
}

function StageMessage({ icon, title, children }: { icon?: ReactNode; title: string; children?: ReactNode }) {
  return (
    <Flex direction="column" align="center" gap={4} px={6} textAlign="center">
      {icon}
      <Heading size="lg" color="whiteAlpha.900">{title}</Heading>
      {children}
    </Flex>
  );
}

export default function ScreenStage({
  roomCode,
  partnerOnline,
  partnerSharing,
  partnerScreen,
  partnerScreenAudio,
  localScreen,
  localCameraStream,
  cameraOn,
  cameraFeeds,
}: ScreenStageProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const [audioUnmuted, setAudioUnmuted] = useState(false);

  const toggleFullscreen = () => {
    if (document.fullscreenElement) {
      void document.exitFullscreen();
    } else {
      void stageRef.current?.requestFullscreen().catch(() => {});
    }
  };

  // Visible remote camera feeds (respects host's cameraVisible flag)
  const visibleFeeds = cameraFeeds.filter(f => f.visible);
  const hasCameras = visibleFeeds.length > 0 || cameraOn;

  let screenContent: ReactNode;
  if (partnerSharing && partnerScreen) {
    screenContent = (
      <>
        <StreamVideo
          stream={partnerScreen}
          muted
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain' }}
        />
        {audioUnmuted && <StreamAudio stream={partnerScreenAudio} />}
        <Box
          position="absolute" top={4} left={4}
          borderRadius="full" bg="blackAlpha.700"
          px={3} py={1.5} fontSize="xs" fontWeight="medium"
          color="whiteAlpha.900" backdropFilter="blur(8px)"
        >
          Screen share
        </Box>
        <Flex position="absolute" bottom={4} right={4} gap={2}>
          <Button
            size="sm" borderRadius="full" bg="blackAlpha.700"
            color="whiteAlpha.900" backdropFilter="blur(8px)"
            leftIcon={<Icon as={audioUnmuted ? Volume2 : VolumeX} boxSize={4} />}
            _hover={{ bg: 'blackAlpha.800' }} _active={{ transform: 'scale(0.95)' }}
            onClick={() => setAudioUnmuted(v => !v)}
          >
            {audioUnmuted ? 'Mute' : 'Unmute'}
          </Button>
          <IconButton
            aria-label="Toggle fullscreen"
            icon={<Icon as={Maximize} boxSize={4} />}
            borderRadius="full" bg="blackAlpha.700"
            color="whiteAlpha.900" backdropFilter="blur(8px)"
            _hover={{ bg: 'blackAlpha.800' }} _active={{ transform: 'scale(0.95)' }}
            onClick={toggleFullscreen}
          />
        </Flex>
      </>
    );
  } else if (localScreen) {
    screenContent = (
      <>
        <StreamVideo stream={localScreen} muted style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain' }} />
        <Flex
          position="absolute" top={4} left={4} align="center" gap={2}
          borderRadius="full" bg="blackAlpha.700"
          px={3} py={1.5} fontSize="xs" fontWeight="medium"
          color="whiteAlpha.900" backdropFilter="blur(8px)"
        >
          <Box h={2} w={2} borderRadius="full" bg="red.500" sx={{ animation: 'pulse 2s infinite' }} />
          You are sharing your screen
        </Flex>
      </>
    );
  } else if (partnerSharing) {
    screenContent = (
      <StageMessage icon={<Spinner color="yellow.400" size="lg" />} title="Connecting to the screen">
        <Text maxW="sm" fontSize="sm" color="whiteAlpha.600">The host is sharing. The picture will appear in a moment.</Text>
      </StageMessage>
    );
  } else if (!partnerOnline) {
    screenContent = (
      <StageMessage title="Waiting for your partner">
        <InviteLink roomCode={roomCode} />
      </StageMessage>
    );
  } else {
    screenContent = (
      <StageMessage icon={<Icon as={Monitor} boxSize={10} color="yellow.400" />} title="Your partner is here">
        <Text maxW="sm" fontSize="sm" color="whiteAlpha.600">
          Press Share screen below to show your movie. Your partner will see it live.
        </Text>
      </StageMessage>
    );
  }

  return (
    <Flex direction="column" gap={3} flex={1}>
      {/* Screen share / waiting area */}
      <Box
        ref={stageRef}
        position="relative"
        display="flex"
        alignItems="center"
        justifyContent="center"
        overflow="hidden"
        borderRadius="2xl"
        border="1px solid"
        borderColor="whiteAlpha.200"
        bg="black"
        minH={{ base: '16rem', sm: '24rem' }}
        boxShadow="2xl"
      >
        {screenContent}
      </Box>

      {/* Camera grid — shown whenever anyone has a camera on */}
      {hasCameras && (
        <Grid
          templateColumns={`repeat(${Math.min(visibleFeeds.length + (cameraOn ? 1 : 0), 4)}, 1fr)`}
          gap={2}
        >
          {/* Local camera preview (always visible to self) */}
          {cameraOn && localCameraStream && (
            <Box
              position="relative"
              borderRadius="xl"
              overflow="hidden"
              bg="gray.900"
              border="1px solid"
              borderColor="blue.500"
              aspectRatio="16/9"
            >
              <StreamVideo
                stream={localCameraStream}
                muted
                style={{ width: '100%', height: '100%', objectFit: 'cover', transform: 'scaleX(-1)' }}
              />
              <Box
                position="absolute" bottom={1.5} left={2}
                fontSize="2xs" color="whiteAlpha.700"
                bg="blackAlpha.600" px={1.5} py={0.5} borderRadius="md"
              >
                You
              </Box>
            </Box>
          )}

          {/* Remote camera feeds */}
          {visibleFeeds.map((feed, i) => (
            <Box
              key={i}
              position="relative"
              borderRadius="xl"
              overflow="hidden"
              bg="gray.900"
              border="1px solid"
              borderColor="whiteAlpha.200"
              aspectRatio="16/9"
            >
              <StreamVideo
                stream={feed.stream}
                muted
                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
              />
            </Box>
          ))}
        </Grid>
      )}
    </Flex>
  );
}
