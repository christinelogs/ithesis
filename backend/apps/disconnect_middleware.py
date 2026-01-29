import logging
from django.http import HttpResponse

logger = logging.getLogger(__name__)

class ClientDisconnectMiddleware:
	"""
	Swallows client disconnect errors (BrokenPipeError/ConnectionResetError) to prevent noisy logs.
	Returns an empty 204 response when the client drops early.
	"""
	def __init__(self, get_response):
		self.get_response = get_response

	def __call__(self, request):
		try:
			return self.get_response(request)
		except (BrokenPipeError, ConnectionResetError) as e:
			logger.info(f"Client disconnected during {request.method} {request.path}: {e}")
			return HttpResponse(status=204)


